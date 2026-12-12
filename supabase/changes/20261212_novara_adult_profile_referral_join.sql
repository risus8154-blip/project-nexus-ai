-- NOVARA adult-only profile gate and late one-time referral attribution.
-- Age is self-declared; DOB and identity documents are deliberately not collected.
begin;

alter table public.novara_players
  add column if not exists display_name text,
  add column if not exists declared_age_years smallint,
  add column if not exists age_attested_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.novara_players'::regclass
      and conname = 'novara_players_adult_profile_check'
  ) then
    alter table public.novara_players
      add constraint novara_players_adult_profile_check check (
        (display_name is null and declared_age_years is null and age_attested_at is null)
        or
        (display_name is not null
          and pg_catalog.char_length(display_name) between 2 and 60
          and declared_age_years between 18 and 120
          and age_attested_at is not null)
      );
  end if;
end;
$$;

create or replace function public.novara_save_player_profile(
  p_telegram_user_id bigint,
  p_player_name text,
  p_age_years smallint,
  p_adult_attested boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_existing_name text;
  v_existing_age smallint;
  v_existing_attested_at timestamptz;
  v_name text;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;
  if p_adult_attested is distinct from true or p_age_years is null or p_age_years < 18 or p_age_years > 120 then
    return jsonb_build_object('ok', false, 'code', 'age_restriction',
      'error', 'NOVARA is available only to players aged 18 or older.');
  end if;

  v_name := pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_player_name, ''), '[[:space:]]+', ' ', 'g'));
  if pg_catalog.char_length(v_name) < 2 or pg_catalog.char_length(v_name) > 60
     or v_name ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'code', 'invalid_player_name',
      'error', 'Enter a player name between 2 and 60 characters.');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select status, display_name, declared_age_years, age_attested_at
    into v_status, v_existing_name, v_existing_age, v_existing_attested_at
  from public.novara_players
  where telegram_user_id = p_telegram_user_id
  for update;

  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  if v_existing_name is not null and v_existing_age between 18 and 120 and v_existing_attested_at is not null then
    return jsonb_build_object('ok', true, 'profileComplete', true,
      'profileAlreadyComplete', true, 'playerName', v_existing_name, 'ageYears', v_existing_age);
  end if;

  update public.novara_players
  set display_name = v_name,
      declared_age_years = p_age_years,
      age_attested_at = pg_catalog.clock_timestamp()
  where telegram_user_id = p_telegram_user_id;

  return jsonb_build_object('ok', true, 'profileComplete', true,
    'profileAlreadyComplete', false, 'playerName', v_name, 'ageYears', p_age_years);
end;
$$;

create or replace function public.novara_apply_referral_code(
  p_telegram_user_id bigint,
  p_referral_code text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_name text;
  v_age smallint;
  v_attested_at timestamptz;
  v_code text;
  v_inviter bigint;
  v_existing_inviter bigint;
  v_descendant_depth integer := 0;
  v_ancestor_depth integer := 0;
  v_cycle boolean := false;
  v_inserted integer := 0;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  v_code := pg_catalog.lower(pg_catalog.btrim(coalesce(p_referral_code, '')));
  if pg_catalog.left(v_code, 4) = 'ref_' then
    v_code := pg_catalog.substr(v_code, 5);
  end if;
  if v_code !~ '^[a-f0-9]{16}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_referral_code',
      'error', 'Enter a valid NOVARA referral code.');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select status, display_name, declared_age_years, age_attested_at
    into v_status, v_name, v_age, v_attested_at
  from public.novara_players
  where telegram_user_id = p_telegram_user_id
  for update;

  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if v_name is null or v_age not between 18 and 120 or v_attested_at is null then
    return jsonb_build_object('ok', false, 'code', 'profile_required');
  end if;
  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  select inviter_user_id into v_existing_inviter
  from public.novara_referrals where referred_user_id = p_telegram_user_id;
  if v_existing_inviter is not null then
    return jsonb_build_object('ok', true, 'referralStatus', 'already_attributed',
      'hasInviter', true, 'canAddReferralCode', false);
  end if;

  select c.telegram_user_id into v_inviter
  from public.novara_referral_codes c
  join public.novara_players p on p.telegram_user_id = c.telegram_user_id
  join public.novara_telegram_account_bindings b
    on b.telegram_user_id = c.telegram_user_id and b.revoked_at is null
  where c.referral_code = v_code and p.status = 'active'
  for share of p, b;

  if v_inviter is null then
    return jsonb_build_object('ok', false, 'code', 'unknown_or_inactive_code',
      'error', 'This referral code is invalid or inactive.');
  end if;
  if v_inviter = p_telegram_user_id then
    return jsonb_build_object('ok', false, 'code', 'self_referral_rejected',
      'error', 'You cannot use your own referral code.');
  end if;

  with recursive descendants(user_id, depth, path) as (
    select r.referred_user_id, 1,
      array[p_telegram_user_id, r.referred_user_id]::bigint[]
    from public.novara_referrals r
    where r.inviter_user_id = p_telegram_user_id
    union all
    select r.referred_user_id, d.depth + 1, d.path || r.referred_user_id
    from descendants d
    join public.novara_referrals r on r.inviter_user_id = d.user_id
    where d.depth < 7 and not (r.referred_user_id = any(d.path))
  )
  select coalesce(max(depth), 0), coalesce(bool_or(user_id = v_inviter), false)
    into v_descendant_depth, v_cycle
  from descendants;

  if v_cycle then
    return jsonb_build_object('ok', false, 'code', 'referral_cycle_rejected',
      'error', 'This referral would create a circular network and cannot be used.');
  end if;

  with recursive ancestors(user_id, depth, path) as (
    select r.inviter_user_id, 1, array[v_inviter, r.inviter_user_id]::bigint[]
    from public.novara_referrals r
    where r.referred_user_id = v_inviter
    union all
    select r.inviter_user_id, a.depth + 1, a.path || r.inviter_user_id
    from ancestors a
    join public.novara_referrals r on r.referred_user_id = a.user_id
    where a.depth < 7 and not (r.inviter_user_id = any(a.path))
  )
  select coalesce(max(depth), 0) into v_ancestor_depth from ancestors;

  if v_ancestor_depth + 1 + v_descendant_depth > 6 then
    return jsonb_build_object('ok', false, 'code', 'referral_depth_exceeded',
      'error', 'This code would exceed the six-level network limit.');
  end if;

  insert into public.novara_referrals (referred_user_id, inviter_user_id, referral_code)
  values (p_telegram_user_id, v_inviter, v_code)
  on conflict (referred_user_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    return jsonb_build_object('ok', true, 'referralStatus', 'linked',
      'hasInviter', true, 'canAddReferralCode', false);
  end if;
  return jsonb_build_object('ok', true, 'referralStatus', 'already_attributed',
    'hasInviter', true, 'canAddReferralCode', false);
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
  v_player_name text;
  v_declared_age_years smallint;
  v_age_attested_at timestamptz;
  v_profile_complete boolean := false;
  v_has_inviter boolean := false;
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
  select status, display_name, declared_age_years, age_attested_at
    into v_player_status, v_player_name, v_declared_age_years, v_age_attested_at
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

  v_profile_complete := v_player_name is not null
    and v_declared_age_years between 18 and 120
    and v_age_attested_at is not null;

  select exists (
    select 1 from public.novara_referrals where referred_user_id = p_telegram_user_id
  ) into v_has_inviter;

  if not v_profile_complete then
    return jsonb_build_object(
      'ok', true,
      'profileComplete', false,
      'profileRequired', true,
      'playerName', null,
      'ageYears', null,
      'hasInviter', v_has_inviter,
      'canAddReferralCode', not v_has_inviter
    );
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
    'profileComplete', true,
    'profileRequired', false,
    'playerName', v_player_name,
    'ageYears', v_declared_age_years,
    'hasInviter', v_has_inviter,
    'canAddReferralCode', not v_has_inviter,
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

  if not exists (
    select 1 from public.novara_players
    where telegram_user_id = p_telegram_user_id
      and display_name is not null
      and declared_age_years between 18 and 120
      and age_attested_at is not null
  ) then
    return jsonb_build_object('ok', false, 'code', 'profile_required');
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
  if not exists (
    select 1 from public.novara_players
    where telegram_user_id = p_telegram_user_id
      and display_name is not null
      and declared_age_years between 18 and 120
      and age_attested_at is not null
  ) then
    return jsonb_build_object('ok', false, 'code', 'profile_required');
  end if;
  select * into v_challenge from public.novara_game_challenges
    where challenge_id = p_challenge_id and telegram_user_id = p_telegram_user_id
    for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'challenge_expired'); end if;
  if v_challenge.status = 'solved' then return jsonb_build_object('ok', true, 'solved', true, 'duplicate', true); end if;
  if v_challenge.status <> 'pending' or v_challenge.expires_at <= v_now then
    update public.novara_game_challenges set status = 'expired' where challenge_id = p_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_expired');
  end if;
  if p_choice is distinct from 'TURNSTILE_VERIFIED' then return jsonb_build_object('ok', false, 'code', 'invalid_verification'); end if;
  update public.novara_game_challenges set status = 'solved', solved_at = v_now where challenge_id = p_challenge_id;
  return jsonb_build_object('ok', true, 'solved', true);
end;
$$;

revoke all on function public.novara_save_player_profile(bigint,text,smallint,boolean) from public, anon, authenticated;
revoke all on function public.novara_apply_referral_code(bigint,text) from public, anon, authenticated;
revoke all on function public.novara_get_player_stats(bigint) from public, anon, authenticated;
revoke all on function public.novara_claim_mining(bigint,uuid) from public, anon, authenticated;
revoke all on function public.novara_solve_challenge(bigint,uuid,text) from public, anon, authenticated;

grant execute on function public.novara_save_player_profile(bigint,text,smallint,boolean) to service_role;
grant execute on function public.novara_apply_referral_code(bigint,text) to service_role;
grant execute on function public.novara_get_player_stats(bigint) to service_role;
grant execute on function public.novara_claim_mining(bigint,uuid) to service_role;
grant execute on function public.novara_solve_challenge(bigint,uuid,text) to service_role;

notify pgrst, 'reload schema';
commit;
