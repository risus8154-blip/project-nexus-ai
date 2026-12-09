-- NOVARA Telegram-account-only binding.
-- Removes the unused fingerprint/device gate while preserving Telegram player IDs,
-- points and challenge history. Apply once after the core preview schema.
begin;

create table if not exists public.novara_telegram_account_bindings (
  telegram_user_id bigint primary key
    references public.novara_players(telegram_user_id) on delete restrict,
  created_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- Preserve existing active Telegram account bindings before removing device hashes.
do $preserve_accounts$
begin
  if to_regclass('public.novara_device_bindings') is not null then
    insert into public.novara_telegram_account_bindings (telegram_user_id, created_at, last_verified_at)
    select telegram_user_id, min(created_at), max(last_verified_at)
    from public.novara_device_bindings
    where revoked_at is null
    group by telegram_user_id
    on conflict (telegram_user_id) do nothing;
  end if;
end
$preserve_accounts$;

alter table public.novara_telegram_account_bindings enable row level security;
revoke all on table public.novara_telegram_account_bindings from public, anon, authenticated;

drop index if exists public.novara_challenges_player_device_time_idx;
alter table public.novara_game_challenges drop column if exists device_id_hash;
create index if not exists novara_challenges_player_time_idx
  on public.novara_game_challenges (telegram_user_id, created_at desc);

create or replace function public.novara_bind_telegram_account(
  p_telegram_user_id bigint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_status text;
  v_existing boolean;
  v_bound bigint;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  insert into public.novara_players (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do nothing;

  select status into v_player_status
  from public.novara_players
  where telegram_user_id = p_telegram_user_id;

  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;

  select exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) into v_existing;

  insert into public.novara_telegram_account_bindings (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do update
    set last_verified_at = now()
    where public.novara_telegram_account_bindings.revoked_at is null
  returning telegram_user_id into v_bound;

  if v_bound is null then
    return jsonb_build_object('ok', false, 'code', 'account_binding_revoked');
  end if;

  update public.novara_players set last_seen_at = now()
  where telegram_user_id = p_telegram_user_id;

  return jsonb_build_object('ok', true, 'bound', true, 'existing', v_existing);
end;
$$;

create or replace function public.novara_get_player_stats(
  p_telegram_user_id bigint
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
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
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
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_tap_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_tap');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
  where telegram_user_id = p_telegram_user_id;

  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;

  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  if exists (select 1 from public.novara_points_ledger where idempotency_key = p_tap_id) then
    select coalesce(sum(points_delta), 0) into v_points
    from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
    select coalesce(sum(points_delta), 0) into v_today
    from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= (date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC');
    return jsonb_build_object('ok', true, 'duplicate', true, 'points', v_points, 'todayPoints', v_today);
  end if;

  select * into v_pending from public.novara_game_challenges
  where telegram_user_id = p_telegram_user_id
  order by created_at desc limit 1 for update;

  if found and v_pending.status = 'pending' then
    if v_pending.expires_at > v_now then
      return jsonb_build_object('ok', false, 'code', 'challenge_required',
        'challenge', jsonb_build_object('id', v_pending.challenge_id));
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
      (telegram_user_id, target_choice, options, expires_at)
    values
      (p_telegram_user_id, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_required',
      'challenge', jsonb_build_object('id', v_challenge_id));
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
      (telegram_user_id, target_choice, options, expires_at)
    values
      (p_telegram_user_id, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points,
      'todayPoints', v_today, 'challenge', jsonb_build_object('id', v_challenge_id));
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today);
end;
$$;

create or replace function public.novara_solve_challenge(
  p_telegram_user_id bigint,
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
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_challenge_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_challenge');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status from public.novara_players
  where telegram_user_id = p_telegram_user_id;

  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;

  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  select * into v_challenge from public.novara_game_challenges
  where challenge_id = p_challenge_id and telegram_user_id = p_telegram_user_id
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
  if p_choice is distinct from 'TURNSTILE_VERIFIED' then
    return jsonb_build_object('ok', false, 'code', 'invalid_verification');
  end if;

  update public.novara_game_challenges set status = 'solved', solved_at = v_now
  where challenge_id = p_challenge_id;
  return jsonb_build_object('ok', true, 'solved', true);
end;
$$;

revoke all on function public.novara_bind_device(bigint, text, text) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint, text) from public, anon, authenticated;
revoke all on function public.novara_award_tap(bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.novara_solve_challenge(bigint, text, uuid, text) from public, anon, authenticated;

drop function if exists public.novara_bind_device(bigint, text, text);
drop function if exists public.novara_get_player_stats(bigint, text);
drop function if exists public.novara_award_tap(bigint, text, uuid);
drop function if exists public.novara_solve_challenge(bigint, text, uuid, text);

drop table if exists public.novara_device_bindings;

revoke all on function public.novara_bind_telegram_account(bigint) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint) from public, anon, authenticated;
revoke all on function public.novara_award_tap(bigint, uuid) from public, anon, authenticated;
revoke all on function public.novara_solve_challenge(bigint, uuid, text) from public, anon, authenticated;

grant execute on function public.novara_bind_telegram_account(bigint) to service_role;
grant execute on function public.novara_get_player_stats(bigint) to service_role;
grant execute on function public.novara_award_tap(bigint, uuid) to service_role;
grant execute on function public.novara_solve_challenge(bigint, uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;
