-- NOVARA PRIMARY CORE SCHEMA
-- Applied to the Primary Supabase project after a zero-row legacy table audit.
-- Off-chain points only. No token, wallet, cash or redemption logic.

begin;

-- Remove only the audited legacy NEXUS Games Center objects.
-- Lock and recheck all tables so concurrent writes cannot be silently discarded.
do $legacy_cleanup$
declare
  v_table text;
  v_rows bigint;
  v_tables text[] := array[
    'nexus_game_activity',
    'nexus_game_automation_controls',
    'nexus_game_research',
    'nexus_game_user_progress',
    'nexus_games'
  ];
begin
  foreach v_table in array v_tables loop
    if to_regclass('public.' || v_table) is not null then
      execute format('lock table public.%I in access exclusive mode', v_table);
    end if;
  end loop;
  foreach v_table in array v_tables loop
    if to_regclass('public.' || v_table) is not null then
      execute format('select count(*) from public.%I', v_table) into v_rows;
      if v_rows <> 0 then
        raise exception 'NOVARA cleanup stopped: public.% contains % rows; export and review before deletion', v_table, v_rows;
      end if;
    end if;
  end loop;
end
$legacy_cleanup$;

drop table if exists public.nexus_game_activity;
drop table if exists public.nexus_game_automation_controls;
drop table if exists public.nexus_game_user_progress;
drop table if exists public.nexus_game_research;
drop table if exists public.nexus_games;

create table if not exists public.novara_players (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  status text not null default 'active' check (status in ('active', 'review', 'suspended')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists public.novara_device_bindings (
  device_id_hash text primary key check (device_id_hash ~ '^[a-f0-9]{64}$'),
  telegram_user_id bigint not null unique references public.novara_players(telegram_user_id) on delete restrict,
  biometric_token_hash text not null check (biometric_token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.novara_points_ledger (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  event_type text not null check (event_type in ('tap', 'admin_adjustment')),
  points_delta integer not null check (points_delta between -1000 and 1),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);
create index if not exists novara_points_user_time_idx
  on public.novara_points_ledger (telegram_user_id, created_at desc);

create table if not exists public.novara_game_challenges (
  challenge_id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  device_id_hash text not null check (device_id_hash ~ '^[a-f0-9]{64}
  options text[] not null,
  attempts integer not null default 0 check (attempts between 0 and 3),
  status text not null default 'pending' check (status in ('pending', 'solved', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  solved_at timestamptz
);
create index if not exists novara_challenges_player_status_idx
  on public.novara_game_challenges (telegram_user_id, status, created_at desc);
create index if not exists novara_challenges_player_device_time_idx
  on public.novara_game_challenges (telegram_user_id, device_id_hash, created_at desc);

alter table public.novara_players enable row level security;
alter table public.novara_device_bindings enable row level security;
alter table public.novara_points_ledger enable row level security;
alter table public.novara_game_challenges enable row level security;

revoke all on table public.novara_players from public, anon, authenticated;
revoke all on table public.novara_device_bindings from public, anon, authenticated;
revoke all on table public.novara_points_ledger from public, anon, authenticated;
revoke all on table public.novara_game_challenges from public, anon, authenticated;
revoke all on sequence public.novara_points_ledger_id_seq from public, anon, authenticated;

create or replace function public.novara_bind_device(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_biometric_token_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing_user bigint;
  v_existing_token text;
  v_existing_device text;
  v_player_status text;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$'
     or p_biometric_token_hash is null or p_biometric_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_binding');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select telegram_user_id, biometric_token_hash
    into v_existing_user, v_existing_token
    from public.novara_device_bindings
    where device_id_hash = p_device_id_hash and revoked_at is null;

  if v_existing_user is not null then
    if v_existing_user <> p_telegram_user_id then
      return jsonb_build_object('ok', false, 'code', 'device_already_registered',
        'message', 'This device is already linked to another Telegram account.');
    end if;
    if v_existing_token <> p_biometric_token_hash then
      return jsonb_build_object('ok', false, 'code', 'biometric_token_mismatch',
        'message', 'Fingerprint token does not match the token enrolled for this account.');
    end if;

    select status into v_player_status from public.novara_players
      where telegram_user_id = p_telegram_user_id;
    if v_player_status is distinct from 'active' then
      return jsonb_build_object('ok', false, 'code', 'account_review',
        'message', 'This account needs a manual security review.');
    end if;

    update public.novara_device_bindings set last_verified_at = now()
      where device_id_hash = p_device_id_hash;
    update public.novara_players set last_seen_at = now()
      where telegram_user_id = p_telegram_user_id;
    return jsonb_build_object('ok', true, 'bound', true, 'existing', true);
  end if;

  select device_id_hash into v_existing_device from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null;
  if v_existing_device is not null and v_existing_device <> p_device_id_hash then
    return jsonb_build_object('ok', false, 'code', 'user_device_change_review',
      'message', 'This account is already linked to another device and needs a reviewed recovery.');
  end if;

  insert into public.novara_players (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do nothing;

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review',
      'message', 'This account needs a manual security review.');
  end if;

  insert into public.novara_device_bindings
    (device_id_hash, telegram_user_id, biometric_token_hash, last_verified_at)
  values
    (p_device_id_hash, p_telegram_user_id, p_biometric_token_hash, now());

  return jsonb_build_object('ok', true, 'bound', true, 'existing', false);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'binding_conflict',
      'message', 'This account or device is already bound.');
end;
$$;

create or replace function public.novara_get_player_stats(
  p_telegram_user_id bigint,
  p_device_id_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points bigint;
  v_today bigint;
  v_player_status text;
begin
  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash
      and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  select coalesce(sum(points_delta), 0) into v_points
    from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
  select coalesce(sum(points_delta), 0) into v_today
    from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC');

  return jsonb_build_object('ok', true, 'points', v_points, 'todayPoints', v_today);
end;
$$;

create or replace function public.novara_award_tap(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_tap_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day_start timestamptz;
  v_last_tap timestamptz;
  v_today bigint;
  v_points bigint;
  v_player_status text;
  v_pending public.novara_game_challenges%rowtype;
  v_challenge_id uuid;
  v_options text[];
  v_target text;
  v_force_challenge boolean := false;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_tap_id is null
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_tap');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  if exists (select 1 from public.novara_points_ledger where idempotency_key = p_tap_id) then
    select coalesce(sum(points_delta), 0) into v_points from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
    select coalesce(sum(points_delta), 0) into v_today from public.novara_points_ledger
      where telegram_user_id = p_telegram_user_id and event_type = 'tap'
        and created_at >= (date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC');
    return jsonb_build_object('ok', true, 'duplicate', true, 'points', v_points, 'todayPoints', v_today);
  end if;

  select * into v_pending from public.novara_game_challenges
    where telegram_user_id = p_telegram_user_id and device_id_hash = p_device_id_hash
    order by created_at desc limit 1 for update;
  if found and v_pending.status = 'pending' then
    if v_pending.expires_at > v_now then
      return jsonb_build_object('ok', false, 'code', 'challenge_required',
        'challenge', jsonb_build_object('id', v_pending.challenge_id, 'target', v_pending.target_choice, 'options', pg_catalog.to_jsonb(v_pending.options)));
    end if;
    update public.novara_game_challenges set status = 'expired'
      where challenge_id = v_pending.challenge_id;
    v_force_challenge := true;
  elsif found and v_pending.status = 'expired' then
    v_force_challenge := true;
  end if;

  v_day_start := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  select count(*), max(created_at) into v_today, v_last_tap
    from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= v_day_start;

  if v_today >= 500 then
    return jsonb_build_object('ok', false, 'code', 'daily_limit', 'todayPoints', v_today);
  end if;

  if v_force_challenge then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_required',
      'challenge', jsonb_build_object('id', v_challenge_id, 'target', v_target, 'options', pg_catalog.to_jsonb(v_options)));
  end if;

  if v_last_tap is not null and v_last_tap > v_now - interval '800 milliseconds' then
    return jsonb_build_object('ok', false, 'code', 'cooldown');
  end if;

  insert into public.novara_points_ledger
    (telegram_user_id, event_type, points_delta, idempotency_key, created_at)
  values (p_telegram_user_id, 'tap', 1, p_tap_id, v_now);

  v_today := v_today + 1;
  select coalesce(sum(points_delta), 0) into v_points
    from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;

  if mod(v_today, 20) = 0 then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points,
      'todayPoints', v_today,
      'challenge', jsonb_build_object('id', v_challenge_id, 'target', v_target, 'options', pg_catalog.to_jsonb(v_options)));
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today);
end;
$$;

create or replace function public.novara_solve_challenge(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_challenge_id uuid,
  p_choice text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.novara_game_challenges%rowtype;
  v_now timestamptz := clock_timestamp();
  v_player_status text;
  v_remaining integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$'
     or p_challenge_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_challenge');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  select * into v_challenge from public.novara_game_challenges
    where challenge_id = p_challenge_id and telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'challenge_expired');
  end if;
  if v_challenge.status = 'solved' then
    return jsonb_build_object('ok', true, 'solved', true, 'duplicate', true);
  end if;
  if v_challenge.status <> 'pending' or v_challenge.expires_at <= v_now then
    update public.novara_game_challenges set status = 'expired'
      where challenge_id = p_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_expired');
  end if;
  if p_choice is null or p_choice !~ '^[A-Z_]{2,16}$'
     or not (p_choice = any(v_challenge.options)) then
    return jsonb_build_object('ok', false, 'code', 'invalid_choice');
  end if;
  if p_choice = v_challenge.target_choice then
    update public.novara_game_challenges set status = 'solved', solved_at = v_now
      where challenge_id = p_challenge_id;
    return jsonb_build_object('ok', true, 'solved', true);
  end if;

  update public.novara_game_challenges
    set attempts = attempts + 1,
        status = case when attempts + 1 >= 3 then 'expired' else 'pending' end
    where challenge_id = p_challenge_id
    returning attempts into v_remaining;

  if v_remaining >= 3 then
    return jsonb_build_object('ok', false, 'code', 'challenge_expired',
      'message', 'Too many incorrect attempts. Tap again to continue with the next check.');
  end if;
  return jsonb_build_object('ok', false, 'code', 'wrong_answer',
    'attemptsRemaining', 3 - v_remaining);
end;
$$;

revoke all on function public.novara_bind_device(bigint, text, text) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint, text) from public, anon, authenticated;
revoke all on function public.novara_award_tap(bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.novara_solve_challenge(bigint, text, uuid, text) from public, anon, authenticated;

grant execute on function public.novara_bind_device(bigint, text, text) to service_role;
grant execute on function public.novara_get_player_stats(bigint, text) to service_role;
grant execute on function public.novara_award_tap(bigint, text, uuid) to service_role;
grant execute on function public.novara_solve_challenge(bigint, text, uuid, text) to service_role;

commit;
),
  target_choice text not null,
  options text[] not null,
  attempts integer not null default 0 check (attempts between 0 and 3),
  status text not null default 'pending' check (status in ('pending', 'solved', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  solved_at timestamptz
);
create index if not exists novara_challenges_player_status_idx
  on public.novara_game_challenges (telegram_user_id, status, created_at desc);
create index if not exists novara_challenges_player_device_time_idx
  on public.novara_game_challenges (telegram_user_id, device_id_hash, created_at desc);

alter table public.novara_players enable row level security;
alter table public.novara_device_bindings enable row level security;
alter table public.novara_points_ledger enable row level security;
alter table public.novara_game_challenges enable row level security;

revoke all on table public.novara_players from public, anon, authenticated;
revoke all on table public.novara_device_bindings from public, anon, authenticated;
revoke all on table public.novara_points_ledger from public, anon, authenticated;
revoke all on table public.novara_game_challenges from public, anon, authenticated;
revoke all on sequence public.novara_points_ledger_id_seq from public, anon, authenticated;

create or replace function public.novara_bind_device(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_biometric_token_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing_user bigint;
  v_existing_token text;
  v_existing_device text;
  v_player_status text;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$'
     or p_biometric_token_hash is null or p_biometric_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_binding');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select telegram_user_id, biometric_token_hash
    into v_existing_user, v_existing_token
    from public.novara_device_bindings
    where device_id_hash = p_device_id_hash and revoked_at is null;

  if v_existing_user is not null then
    if v_existing_user <> p_telegram_user_id then
      return jsonb_build_object('ok', false, 'code', 'device_already_registered',
        'message', 'This device is already linked to another Telegram account.');
    end if;
    if v_existing_token <> p_biometric_token_hash then
      return jsonb_build_object('ok', false, 'code', 'biometric_token_mismatch',
        'message', 'Fingerprint token does not match the token enrolled for this account.');
    end if;

    select status into v_player_status from public.novara_players
      where telegram_user_id = p_telegram_user_id;
    if v_player_status is distinct from 'active' then
      return jsonb_build_object('ok', false, 'code', 'account_review',
        'message', 'This account needs a manual security review.');
    end if;

    update public.novara_device_bindings set last_verified_at = now()
      where device_id_hash = p_device_id_hash;
    update public.novara_players set last_seen_at = now()
      where telegram_user_id = p_telegram_user_id;
    return jsonb_build_object('ok', true, 'bound', true, 'existing', true);
  end if;

  select device_id_hash into v_existing_device from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null;
  if v_existing_device is not null and v_existing_device <> p_device_id_hash then
    return jsonb_build_object('ok', false, 'code', 'user_device_change_review',
      'message', 'This account is already linked to another device and needs a reviewed recovery.');
  end if;

  insert into public.novara_players (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do nothing;

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review',
      'message', 'This account needs a manual security review.');
  end if;

  insert into public.novara_device_bindings
    (device_id_hash, telegram_user_id, biometric_token_hash, last_verified_at)
  values
    (p_device_id_hash, p_telegram_user_id, p_biometric_token_hash, now());

  return jsonb_build_object('ok', true, 'bound', true, 'existing', false);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'binding_conflict',
      'message', 'This account or device is already bound.');
end;
$$;

create or replace function public.novara_get_player_stats(
  p_telegram_user_id bigint,
  p_device_id_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points bigint;
  v_today bigint;
  v_player_status text;
begin
  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash
      and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  select coalesce(sum(points_delta), 0) into v_points
    from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
  select coalesce(sum(points_delta), 0) into v_today
    from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC');

  return jsonb_build_object('ok', true, 'points', v_points, 'todayPoints', v_today);
end;
$$;

create or replace function public.novara_award_tap(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_tap_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day_start timestamptz;
  v_last_tap timestamptz;
  v_today bigint;
  v_points bigint;
  v_player_status text;
  v_pending public.novara_game_challenges%rowtype;
  v_challenge_id uuid;
  v_options text[];
  v_target text;
  v_force_challenge boolean := false;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_tap_id is null
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_tap');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  if exists (select 1 from public.novara_points_ledger where idempotency_key = p_tap_id) then
    select coalesce(sum(points_delta), 0) into v_points from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
    select coalesce(sum(points_delta), 0) into v_today from public.novara_points_ledger
      where telegram_user_id = p_telegram_user_id and event_type = 'tap'
        and created_at >= (date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC');
    return jsonb_build_object('ok', true, 'duplicate', true, 'points', v_points, 'todayPoints', v_today);
  end if;

  select * into v_pending from public.novara_game_challenges
    where telegram_user_id = p_telegram_user_id and device_id_hash = p_device_id_hash
    order by created_at desc limit 1 for update;
  if found and v_pending.status = 'pending' then
    if v_pending.expires_at > v_now then
      return jsonb_build_object('ok', false, 'code', 'challenge_required',
        'challenge', jsonb_build_object('id', v_pending.challenge_id, 'target', v_pending.target_choice, 'options', pg_catalog.to_jsonb(v_pending.options)));
    end if;
    update public.novara_game_challenges set status = 'expired'
      where challenge_id = v_pending.challenge_id;
    v_force_challenge := true;
  elsif found and v_pending.status = 'expired' then
    v_force_challenge := true;
  end if;

  v_day_start := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  select count(*), max(created_at) into v_today, v_last_tap
    from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= v_day_start;

  if v_today >= 500 then
    return jsonb_build_object('ok', false, 'code', 'daily_limit', 'todayPoints', v_today);
  end if;

  if v_force_challenge then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_required',
      'challenge', jsonb_build_object('id', v_challenge_id, 'target', v_target, 'options', pg_catalog.to_jsonb(v_options)));
  end if;

  if v_last_tap is not null and v_last_tap > v_now - interval '800 milliseconds' then
    return jsonb_build_object('ok', false, 'code', 'cooldown');
  end if;

  insert into public.novara_points_ledger
    (telegram_user_id, event_type, points_delta, idempotency_key, created_at)
  values (p_telegram_user_id, 'tap', 1, p_tap_id, v_now);

  v_today := v_today + 1;
  select coalesce(sum(points_delta), 0) into v_points
    from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;

  if mod(v_today, 20) = 0 then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points,
      'todayPoints', v_today,
      'challenge', jsonb_build_object('id', v_challenge_id, 'target', v_target, 'options', pg_catalog.to_jsonb(v_options)));
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today);
end;
$$;

create or replace function public.novara_solve_challenge(
  p_telegram_user_id bigint,
  p_device_id_hash text,
  p_challenge_id uuid,
  p_choice text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.novara_game_challenges%rowtype;
  v_now timestamptz := clock_timestamp();
  v_player_status text;
  v_remaining integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_device_id_hash is null or p_device_id_hash !~ '^[a-f0-9]{64}$'
     or p_challenge_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_challenge');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
    where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_device_bindings
    where telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'device_binding_required');
  end if;

  select * into v_challenge from public.novara_game_challenges
    where challenge_id = p_challenge_id and telegram_user_id = p_telegram_user_id
      and device_id_hash = p_device_id_hash
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'challenge_expired');
  end if;
  if v_challenge.status = 'solved' then
    return jsonb_build_object('ok', true, 'solved', true, 'duplicate', true);
  end if;
  if v_challenge.status <> 'pending' or v_challenge.expires_at <= v_now then
    update public.novara_game_challenges set status = 'expired'
      where challenge_id = p_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_expired');
  end if;
  if p_choice is null or p_choice !~ '^[A-Z_]{2,16}$'
     or not (p_choice = any(v_challenge.options)) then
    return jsonb_build_object('ok', false, 'code', 'invalid_choice');
  end if;
  if p_choice = v_challenge.target_choice then
    update public.novara_game_challenges set status = 'solved', solved_at = v_now
      where challenge_id = p_challenge_id;
    return jsonb_build_object('ok', true, 'solved', true);
  end if;

  update public.novara_game_challenges
    set attempts = attempts + 1,
        status = case when attempts + 1 >= 3 then 'expired' else 'pending' end
    where challenge_id = p_challenge_id
    returning attempts into v_remaining;

  if v_remaining >= 3 then
    return jsonb_build_object('ok', false, 'code', 'challenge_expired',
      'message', 'Too many incorrect attempts. Tap again to continue with the next check.');
  end if;
  return jsonb_build_object('ok', false, 'code', 'wrong_answer',
    'attemptsRemaining', 3 - v_remaining);
end;
$$;

revoke all on function public.novara_bind_device(bigint, text, text) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint, text) from public, anon, authenticated;
revoke all on function public.novara_award_tap(bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.novara_solve_challenge(bigint, text, uuid, text) from public, anon, authenticated;

grant execute on function public.novara_bind_device(bigint, text, text) to service_role;
grant execute on function public.novara_get_player_stats(bigint, text) to service_role;
grant execute on function public.novara_award_tap(bigint, text, uuid) to service_role;
grant execute on function public.novara_solve_challenge(bigint, text, uuid, text) to service_role;

commit;
