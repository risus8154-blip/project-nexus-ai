-- NOVARA hourly mining, six-level referral tracking and fixed off-chain game-token pool.
-- This migration is additive: historical point records are preserved unchanged.
begin;

create table if not exists public.novara_referral_codes (
  telegram_user_id bigint primary key
    references public.novara_players(telegram_user_id) on delete restrict,
  referral_code text not null unique
    check (referral_code ~ '^[a-f0-9]{16}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.novara_referrals (
  referred_user_id bigint primary key
    references public.novara_players(telegram_user_id) on delete restrict,
  inviter_user_id bigint not null
    references public.novara_players(telegram_user_id) on delete restrict,
  referral_code text not null,
  referred_at timestamptz not null default now(),
  constraint novara_referrals_no_self_referral
    check (referred_user_id <> inviter_user_id)
);
create index if not exists novara_referrals_inviter_idx
  on public.novara_referrals (inviter_user_id, referred_at desc);

create table if not exists public.novara_token_ledger (
  id bigint generated always as identity primary key,
  beneficiary_user_id bigint not null
    references public.novara_players(telegram_user_id) on delete restrict,
  event_type text not null check (event_type in ('mining', 'referral')),
  amount numeric(24,8) not null check (amount > 0),
  idempotency_key uuid not null unique default gen_random_uuid(),
  source_event_id uuid not null,
  source_telegram_user_id bigint not null
    references public.novara_players(telegram_user_id) on delete restrict,
  referral_level smallint,
  created_at timestamptz not null default now(),
  constraint novara_token_ledger_event_shape check (
    (event_type = 'mining'
      and beneficiary_user_id = source_telegram_user_id
      and referral_level is null
      and amount = 1)
    or
    (event_type = 'referral'
      and beneficiary_user_id <> source_telegram_user_id
      and referral_level is not null
      and referral_level between 1 and 6)
  )
);
create unique index if not exists novara_token_ledger_mining_source_unique
  on public.novara_token_ledger (source_event_id, source_telegram_user_id)
  where event_type = 'mining';
create unique index if not exists novara_token_ledger_referral_credit_unique
  on public.novara_token_ledger
    (source_event_id, source_telegram_user_id, beneficiary_user_id, referral_level)
  where event_type = 'referral';
create index if not exists novara_token_ledger_beneficiary_time_idx
  on public.novara_token_ledger (beneficiary_user_id, created_at desc);
create index if not exists novara_token_ledger_mining_time_idx
  on public.novara_token_ledger (created_at desc)
  where event_type = 'mining';

create table if not exists public.novara_game_economy (
  id smallint primary key check (id = 1),
  total_supply numeric(24,8) not null check (total_supply = 10000000000),
  game_pool numeric(24,8) not null check (game_pool = 3000000000),
  pool_used numeric(24,8) not null default 0 check (pool_used >= 0 and pool_used <= game_pool),
  referral_payouts_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (game_pool <= total_supply)
);
alter table public.novara_game_economy
  add column if not exists referral_payouts_enabled boolean not null default false;

insert into public.novara_game_economy (id, total_supply, game_pool)
values (1, 10000000000, 3000000000)
on conflict (id) do nothing;

-- Give every current player a stable share code. Existing accounts do not get a retroactive inviter.
insert into public.novara_referral_codes (telegram_user_id, referral_code)
select p.telegram_user_id,
       lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
from public.novara_players p
on conflict (telegram_user_id) do nothing;

alter table public.novara_referral_codes enable row level security;
alter table public.novara_referrals enable row level security;
alter table public.novara_token_ledger enable row level security;
alter table public.novara_game_economy enable row level security;

revoke all on table public.novara_referral_codes from public, anon, authenticated;
revoke all on table public.novara_referrals from public, anon, authenticated;
revoke all on table public.novara_token_ledger from public, anon, authenticated;
revoke all on table public.novara_game_economy from public, anon, authenticated;
revoke all on sequence public.novara_token_ledger_id_seq from public, anon, authenticated;

drop function if exists public.novara_bind_telegram_account(bigint);

create or replace function public.novara_bind_telegram_account(
  p_telegram_user_id bigint,
  p_referral_code text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_status text;
  v_existing boolean;
  v_bound bigint;
  v_new_rows integer := 0;
  v_code text;
  v_inviter bigint;
  v_referral_status text := 'none';
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  insert into public.novara_players (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do nothing;
  get diagnostics v_new_rows = row_count;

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

  insert into public.novara_referral_codes (telegram_user_id, referral_code)
  values (p_telegram_user_id, lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)))
  on conflict (telegram_user_id) do nothing;

  -- Referral attribution is accepted only once, at first player creation.
  -- Existing players cannot attach or replace an inviter by reopening a referral URL.
  if v_new_rows = 1 and nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    v_code := lower(trim(p_referral_code));
    if left(v_code, 4) = 'ref_' then
      v_code := substr(v_code, 5);
    end if;

    if v_code !~ '^[a-f0-9]{16}$' then
      v_referral_status := 'invalid_code';
    else
      select c.telegram_user_id into v_inviter
      from public.novara_referral_codes c
      join public.novara_players p on p.telegram_user_id = c.telegram_user_id
      join public.novara_telegram_account_bindings b
        on b.telegram_user_id = c.telegram_user_id and b.revoked_at is null
      where c.referral_code = v_code and p.status = 'active';

      if v_inviter is null then
        v_referral_status := 'unknown_or_inactive_code';
      elsif v_inviter = p_telegram_user_id then
        v_referral_status := 'self_referral_rejected';
      else
        insert into public.novara_referrals
          (referred_user_id, inviter_user_id, referral_code)
        values (p_telegram_user_id, v_inviter, v_code)
        on conflict (referred_user_id) do nothing;
        if found then
          v_referral_status := 'linked';
        else
          v_referral_status := 'already_attributed';
        end if;
      end if;
    end if;
  elsif v_new_rows = 0 and nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    v_referral_status := 'existing_account_not_reassigned';
  end if;

  update public.novara_players set last_seen_at = now()
  where telegram_user_id = p_telegram_user_id;

  select referral_code into v_code
  from public.novara_referral_codes
  where telegram_user_id = p_telegram_user_id;

  return jsonb_build_object(
    'ok', true,
    'bound', true,
    'existing', v_existing,
    'referralCode', v_code,
    'referralStatus', v_referral_status
  );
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
  v_now timestamptz := clock_timestamp();
  v_player_status text;
  v_balance numeric(24,8);
  v_mined numeric(24,8);
  v_referral_rewards numeric(24,8);
  v_today_count bigint;
  v_last_mining timestamptz;
  v_first_mining timestamptz;
  v_next_mining timestamptz;
  v_referral_code text;
  v_direct_referrals bigint;
  v_network_referrals bigint;
  v_referral_network_by_level jsonb;
  v_referral_by_level jsonb;
  v_total_supply numeric(24,8);
  v_game_pool numeric(24,8);
  v_pool_used numeric(24,8);
  v_remaining numeric(24,8);
  v_referral_payouts_enabled boolean := false;
  v_commission_rate numeric(12,8) := 0;
  v_rates numeric[] := array[0.03, 0.02, 0.01, 0.005, 0.0025, 0.00125]::numeric[];
  v_mining_available boolean := false;
begin
  select status into v_player_status
  from public.novara_players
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

  select coalesce(sum(amount), 0) into v_balance
  from public.novara_token_ledger
  where beneficiary_user_id = p_telegram_user_id;

  select coalesce(sum(amount), 0) into v_mined
  from public.novara_token_ledger
  where beneficiary_user_id = p_telegram_user_id and event_type = 'mining';

  select coalesce(sum(amount), 0) into v_referral_rewards
  from public.novara_token_ledger
  where beneficiary_user_id = p_telegram_user_id and event_type = 'referral';

  select count(*), max(created_at), min(created_at)
    into v_today_count, v_last_mining, v_first_mining
  from public.novara_token_ledger
  where beneficiary_user_id = p_telegram_user_id
    and event_type = 'mining'
    and created_at >= v_now - interval '24 hours';

  select referral_code into v_referral_code
  from public.novara_referral_codes
  where telegram_user_id = p_telegram_user_id;

  select count(*) into v_direct_referrals
  from public.novara_referrals
  where inviter_user_id = p_telegram_user_id;

  with recursive network(user_id, level, path) as (
    select r.referred_user_id, 1, array[p_telegram_user_id, r.referred_user_id]::bigint[]
    from public.novara_referrals r
    where r.inviter_user_id = p_telegram_user_id
    union all
    select r.referred_user_id, n.level + 1, n.path || r.referred_user_id
    from network n
    join public.novara_referrals r on r.inviter_user_id = n.user_id
    where n.level < 6 and not (r.referred_user_id = any(n.path))
  ),
  counts as (
    select level, count(*) as users from network group by level
  )
  select coalesce(sum(users), 0),
         coalesce(jsonb_agg(jsonb_build_object('level', level, 'users', users) order by level), '[]'::jsonb)
    into v_network_referrals, v_referral_network_by_level
  from counts;

  select coalesce(jsonb_agg(
    jsonb_build_object('level', t.referral_level, 'earned', t.earned)
    order by t.referral_level
  ), '[]'::jsonb) into v_referral_by_level
  from (
    select referral_level, sum(amount) as earned
    from public.novara_token_ledger
    where beneficiary_user_id = p_telegram_user_id and event_type = 'referral'
    group by referral_level
  ) t;

  select total_supply, game_pool, pool_used, referral_payouts_enabled
    into v_total_supply, v_game_pool, v_pool_used, v_referral_payouts_enabled
  from public.novara_game_economy where id = 1;

  v_remaining := greatest(0, v_game_pool - v_pool_used);

  if v_referral_payouts_enabled then
    with recursive ancestors(level, user_id, path) as (
      select 1, r.inviter_user_id, array[p_telegram_user_id, r.inviter_user_id]::bigint[]
      from public.novara_referrals r
      where r.referred_user_id = p_telegram_user_id
      union all
      select a.level + 1, r.inviter_user_id, a.path || r.inviter_user_id
      from ancestors a
      join public.novara_referrals r on r.referred_user_id = a.user_id
      where a.level < 6 and not (r.inviter_user_id = any(a.path))
    )
    select coalesce(sum(v_rates[a.level]), 0) into v_commission_rate
    from ancestors a
    join public.novara_players p on p.telegram_user_id = a.user_id and p.status = 'active'
    join public.novara_telegram_account_bindings b
      on b.telegram_user_id = a.user_id and b.revoked_at is null;
  end if;

  if v_today_count >= 12 then
    v_next_mining := v_first_mining + interval '24 hours';
  elsif v_last_mining is not null and v_last_mining + interval '1 hour' > v_now then
    v_next_mining := v_last_mining + interval '1 hour';
  elsif v_remaining >= (1 + v_commission_rate) then
    v_next_mining := null;
  end if;

  v_mining_available := v_today_count < 12
    and (v_last_mining is null or v_last_mining <= v_now - interval '1 hour')
    and v_remaining >= (1 + v_commission_rate);

  return jsonb_build_object(
    'ok', true,
    'tokenBalance', v_balance,
    'points', v_balance,
    'minedByYou', v_mined,
    'todayPoints', v_today_count,
    'dailyMiningCount', v_today_count,
    'dailyMiningLimit', 12,
    'miningAvailable', v_mining_available,
    'nextMiningAt', v_next_mining,
    'referralCode', v_referral_code,
    'directReferrals', v_direct_referrals,
    'networkReferrals', v_network_referrals,
    'referralNetworkByLevel', v_referral_network_by_level,
    'referralRewards', v_referral_rewards,
    'referralPayoutsEnabled', v_referral_payouts_enabled,
    'referralByLevel', v_referral_by_level,
    'referralRates', jsonb_build_array(
      jsonb_build_object('level', 1, 'percent', 3),
      jsonb_build_object('level', 2, 'percent', 2),
      jsonb_build_object('level', 3, 'percent', 1),
      jsonb_build_object('level', 4, 'percent', 0.5),
      jsonb_build_object('level', 5, 'percent', 0.25),
      jsonb_build_object('level', 6, 'percent', 0.125)
    ),
    'totalSupply', v_total_supply,
    'gamePool', v_game_pool,
    'poolUsed', v_pool_used,
    'remainingPool', v_remaining,
    'minedTotal', (select coalesce(sum(amount), 0) from public.novara_token_ledger where event_type = 'mining'),
    'referralDistributed', (select coalesce(sum(amount), 0) from public.novara_token_ledger where event_type = 'referral')
  );
end;
$$;

create or replace function public.novara_get_public_tokenomics()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ok', true,
    'totalSupply', e.total_supply,
    'gamePool', e.game_pool,
    'poolUsed', e.pool_used,
    'remainingPool', greatest(0, e.game_pool - e.pool_used),
    'minedTotal', coalesce((select sum(amount) from public.novara_token_ledger where event_type = 'mining'), 0),
    'referralDistributed', coalesce((select sum(amount) from public.novara_token_ledger where event_type = 'referral'), 0),
    'referralPayoutsEnabled', e.referral_payouts_enabled,
    'totalPlayers', (select count(*) from public.novara_players),
    'activePlayers24h', (select count(*) from public.novara_players where last_seen_at >= now() - interval '24 hours'),
    'activeMiners24h', (select count(distinct beneficiary_user_id) from public.novara_token_ledger
      where event_type = 'mining' and created_at >= now() - interval '24 hours'),
    'snapshotAt', now()
  )
  from public.novara_game_economy e
  where e.id = 1;
$$;

create or replace function public.novara_claim_mining(
  p_telegram_user_id bigint,
  p_claim_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_player_status text;
  v_pending public.novara_game_challenges%rowtype;
  v_challenge_id uuid;
  v_options text[];
  v_target text;
  v_force_challenge boolean := false;
  v_today_count bigint;
  v_last_mining timestamptz;
  v_first_mining timestamptz;
  v_game_pool numeric(24,8);
  v_pool_used numeric(24,8);
  v_remaining numeric(24,8);
  v_referral_payouts_enabled boolean := false;
  v_rates numeric[] := array[0.03, 0.02, 0.01, 0.005, 0.0025, 0.00125]::numeric[];
  v_commission_rate numeric(12,8) := 0;
  v_commission_total numeric(24,8) := 0;
  v_upline record;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_claim_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_mining_claim');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  select status into v_player_status
  from public.novara_players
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

  if exists (
    select 1 from public.novara_token_ledger
    where event_type = 'mining'
      and source_event_id = p_claim_id
      and source_telegram_user_id = p_telegram_user_id
  ) then
    return public.novara_get_player_stats(p_telegram_user_id)
      || jsonb_build_object('ok', true, 'duplicate', true, 'awarded', 0);
  end if;

  select * into v_pending
  from public.novara_game_challenges
  where telegram_user_id = p_telegram_user_id
  order by created_at desc
  limit 1
  for update;

  if found and v_pending.status = 'pending' then
    if v_pending.expires_at > v_now then
      return jsonb_build_object('ok', false, 'code', 'challenge_required',
        'challenge', jsonb_build_object('id', v_pending.challenge_id));
    end if;
    update public.novara_game_challenges
      set status = 'expired'
      where challenge_id = v_pending.challenge_id;
    v_force_challenge := true;
  elsif found and v_pending.status = 'expired' then
    v_force_challenge := true;
  end if;

  select count(*), max(created_at), min(created_at)
    into v_today_count, v_last_mining, v_first_mining
  from public.novara_token_ledger
  where beneficiary_user_id = p_telegram_user_id
    and event_type = 'mining'
    and created_at >= v_now - interval '24 hours';

  if v_today_count >= 12 then
    return jsonb_build_object('ok', false, 'code', 'daily_limit',
      'todayPoints', v_today_count,
      'dailyMiningCount', v_today_count,
      'nextMiningAt', v_first_mining + interval '24 hours');
  end if;

  if v_last_mining is not null and v_last_mining > v_now - interval '1 hour' then
    return jsonb_build_object('ok', false, 'code', 'cooldown',
      'todayPoints', v_today_count,
      'dailyMiningCount', v_today_count,
      'nextMiningAt', v_last_mining + interval '1 hour');
  end if;

  select game_pool, referral_payouts_enabled into v_game_pool, v_referral_payouts_enabled
  from public.novara_game_economy
  where id = 1
  for update;

  select pool_used into v_pool_used
  from public.novara_game_economy where id = 1;
  v_remaining := greatest(0, v_game_pool - v_pool_used);

  if v_referral_payouts_enabled then
    with recursive ancestors(level, user_id, path) as (
      select 1, r.inviter_user_id, array[p_telegram_user_id, r.inviter_user_id]::bigint[]
      from public.novara_referrals r
      where r.referred_user_id = p_telegram_user_id
      union all
      select a.level + 1, r.inviter_user_id, a.path || r.inviter_user_id
      from ancestors a
      join public.novara_referrals r on r.referred_user_id = a.user_id
      where a.level < 6 and not (r.inviter_user_id = any(a.path))
    )
    select coalesce(sum(v_rates[a.level]), 0) into v_commission_rate
    from ancestors a
    join public.novara_players p on p.telegram_user_id = a.user_id and p.status = 'active'
    join public.novara_telegram_account_bindings b
      on b.telegram_user_id = a.user_id and b.revoked_at is null;
  end if;

  if v_remaining < (1 + v_commission_rate) then
    return jsonb_build_object('ok', false, 'code', 'pool_exhausted',
      'remainingPool', v_remaining);
  end if;

  -- Re-verify at least every fifth successful mining claim, plus after an expired challenge.
  if v_force_challenge or (
    v_today_count > 0
    and mod(v_today_count, 5) = 0
    and not exists (
      select 1 from public.novara_game_challenges
      where telegram_user_id = p_telegram_user_id
        and status = 'solved'
        and created_at > coalesce(v_last_mining, '-infinity'::timestamptz)
    )
  ) then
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

  insert into public.novara_token_ledger
    (beneficiary_user_id, event_type, amount, source_event_id, source_telegram_user_id, referral_level)
  values
    (p_telegram_user_id, 'mining', 1, p_claim_id, p_telegram_user_id, null);

  -- Referral credits remain disabled until a separate legal approval and controlled enablement.
  if v_referral_payouts_enabled then
  for v_upline in
    with recursive ancestors(level, user_id, path) as (
      select 1, r.inviter_user_id, array[p_telegram_user_id, r.inviter_user_id]::bigint[]
      from public.novara_referrals r
      where r.referred_user_id = p_telegram_user_id
      union all
      select a.level + 1, r.inviter_user_id, a.path || r.inviter_user_id
      from ancestors a
      join public.novara_referrals r on r.referred_user_id = a.user_id
      where a.level < 6 and not (r.inviter_user_id = any(a.path))
    )
    select a.level, a.user_id, v_rates[a.level] as rate
    from ancestors a
    join public.novara_players p on p.telegram_user_id = a.user_id and p.status = 'active'
    join public.novara_telegram_account_bindings b
      on b.telegram_user_id = a.user_id and b.revoked_at is null
    order by a.level
  loop
    insert into public.novara_token_ledger
      (beneficiary_user_id, event_type, amount, source_event_id, source_telegram_user_id, referral_level)
    values
      (v_upline.user_id, 'referral', round(v_upline.rate::numeric, 8),
       p_claim_id, p_telegram_user_id, v_upline.level);
    v_commission_total := v_commission_total + round(v_upline.rate::numeric, 8);
  end loop;
  end if;

  update public.novara_game_economy
    set pool_used = pool_used + 1 + v_commission_total,
        updated_at = v_now
    where id = 1;

  return public.novara_get_player_stats(p_telegram_user_id)
    || jsonb_build_object(
      'ok', true,
      'duplicate', false,
      'awarded', 1,
      'referralDistributedThisClaim', v_commission_total,
      'referralPayoutsEnabled', v_referral_payouts_enabled
    );
end;
$$;

revoke all on function public.novara_bind_telegram_account(bigint, text) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint) from public, anon, authenticated;
revoke all on function public.novara_get_public_tokenomics() from public, anon, authenticated;
revoke all on function public.novara_claim_mining(bigint, uuid) from public, anon, authenticated;
revoke all on function public.novara_award_tap(bigint, uuid) from public, anon, authenticated, service_role;

grant execute on function public.novara_bind_telegram_account(bigint, text) to service_role;
grant execute on function public.novara_get_player_stats(bigint) to service_role;
grant execute on function public.novara_get_public_tokenomics() to service_role;
grant execute on function public.novara_claim_mining(bigint, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
