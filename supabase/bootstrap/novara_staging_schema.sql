--
-- PostgreSQL database dump
--

\restrict rR9CuGRUH8aV3k8FNeqZp7ZGBKrgedaNWM5tYjRIMzaXalpYMsCXTFfmzBkmI6e

-- Dumped from database version 17.12
-- Dumped by pg_dump version 18.7 (Ubuntu 18.7-1.pgdg26.04+5)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: novara_apply_referral_code(bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_apply_referral_code(p_telegram_user_id bigint, p_referral_code text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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

  perform pg_catalog.pg_advisory_xact_lock(734192821, 1);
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
$_$;


--
-- Name: novara_award_tap(bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_award_tap(p_telegram_user_id bigint, p_tap_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_now timestamptz := clock_timestamp(); v_day_start timestamptz; v_last_tap timestamptz;
  v_today bigint; v_points bigint; v_player_status text; v_pending public.novara_game_challenges%rowtype;
  v_challenge_id uuid; v_options text[]; v_target text; v_force_challenge boolean := false;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_tap_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_tap');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select status into v_player_status from public.novara_players where telegram_user_id = p_telegram_user_id;
  if v_player_status is distinct from 'active' then return jsonb_build_object('ok', false, 'code', 'account_review'); end if;
  if not exists (select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;
  if exists (select 1 from public.novara_points_ledger where idempotency_key = p_tap_id) then
    select coalesce(sum(points_delta), 0) into v_points from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
    select coalesce(sum(points_delta), 0) into v_today from public.novara_points_ledger
      where telegram_user_id = p_telegram_user_id and event_type = 'tap'
      and created_at >= (date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC');
    return jsonb_build_object('ok', true, 'duplicate', true, 'points', v_points, 'todayPoints', v_today);
  end if;
  select * into v_pending from public.novara_game_challenges where telegram_user_id = p_telegram_user_id
    order by created_at desc limit 1 for update;
  if found and v_pending.status = 'pending' then
    if v_pending.expires_at > v_now then return jsonb_build_object('ok', false, 'code', 'challenge_required',
      'challenge', jsonb_build_object('id', v_pending.challenge_id)); end if;
    update public.novara_game_challenges set status = 'expired' where challenge_id = v_pending.challenge_id;
    v_force_challenge := true;
  elsif found and v_pending.status = 'expired' then v_force_challenge := true;
  end if;
  v_day_start := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  select count(*), max(created_at) into v_today, v_last_tap from public.novara_points_ledger
    where telegram_user_id = p_telegram_user_id and event_type = 'tap' and created_at >= v_day_start;
  if v_today >= 500 then return jsonb_build_object('ok', false, 'code', 'daily_limit', 'todayPoints', v_today); end if;
  if v_force_challenge then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges (telegram_user_id, target_choice, options, expires_at)
      values (p_telegram_user_id, v_target, v_options, v_now + interval '90 seconds')
      returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', false, 'code', 'challenge_required', 'challenge', jsonb_build_object('id', v_challenge_id));
  end if;
  if v_last_tap is not null and v_last_tap > v_now - interval '800 milliseconds' then
    return jsonb_build_object('ok', false, 'code', 'cooldown');
  end if;
  insert into public.novara_points_ledger (telegram_user_id, event_type, points_delta, idempotency_key, created_at)
    values (p_telegram_user_id, 'tap', 1, p_tap_id, v_now);
  v_today := v_today + 1;
  select coalesce(sum(points_delta), 0) into v_points from public.novara_points_ledger where telegram_user_id = p_telegram_user_id;
  if mod(v_today, 20) = 0 then
    select pg_catalog.array_agg(t.choice order by random()) into v_options
      from unnest(array['STAR', 'MOON', 'SUN', 'DIAMOND']::text[]) as t(choice);
    v_target := v_options[1 + floor(random() * 4)::integer];
    insert into public.novara_game_challenges (telegram_user_id, target_choice, options, expires_at)
      values (p_telegram_user_id, v_target, v_options, v_now + interval '90 seconds')
      returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today,
      'challenge', jsonb_build_object('id', v_challenge_id));
  end if;
  return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today);
end; $$;


--
-- Name: novara_bind_telegram_account(bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_bind_telegram_account(p_telegram_user_id bigint, p_referral_code text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_player_status text;
  v_existing boolean;
  v_bound bigint;
  v_new_rows integer := 0;
  v_code text;
  v_inviter bigint;
  v_ancestor_depth integer := 0;
  v_referral_status text := 'none';
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  if nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    perform pg_catalog.pg_advisory_xact_lock(734192821, 1);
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

        if v_ancestor_depth >= 6 then
          v_referral_status := 'referral_depth_exceeded';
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
$_$;


--
-- Name: novara_championship_claim_ip(bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_championship_claim_ip(p_telegram_user_id bigint, p_ip_digest text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_existing public.novara_championship_ip_claims%rowtype;
  v_xp bigint;
  v_was_existing boolean := false;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_ip_digest is null or p_ip_digest !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok',false,'eligible',false,'code','invalid_ip_claim');
  end if;

  if not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null and b.revoked_at is null
  ) then
    return jsonb_build_object('ok',false,'eligible',false,'code','player_not_eligible');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select * into v_existing
    from public.novara_championship_ip_claims
    where telegram_user_id=p_telegram_user_id;

  if found then
    v_was_existing := true;
  else
    insert into public.novara_championship_ip_claims(telegram_user_id,ip_digest)
    values(p_telegram_user_id,p_ip_digest)
    on conflict do nothing;

    select * into v_existing
      from public.novara_championship_ip_claims
      where telegram_user_id=p_telegram_user_id;
  end if;

  if found then
    select f.xp into v_xp
      from public.novara_farms f
      where f.telegram_user_id=p_telegram_user_id;
    if v_xp is not null then
      perform public.novara_championship_record_eligible_completion(p_telegram_user_id,v_xp);
    end if;

    return jsonb_build_object(
      'ok',true,
      'eligible',true,
      'code',case when v_was_existing then 'already_claimed' else 'eligible_first_claim' end,
      'claimedAt',v_existing.claimed_at
    );
  end if;

  return jsonb_build_object('ok',true,'eligible',false,'code','ip_already_claimed');
end;
$_$;


--
-- Name: novara_championship_get_first_verified_completion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_championship_get_first_verified_completion() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'ok', true,
    'winner', (
      select jsonb_build_object(
        'completionOrder', c.completion_order,
        'telegramUserId', c.telegram_user_id,
        'completedAt', c.completed_at,
        'xpAtCompletion', c.xp_at_completion
      )
      from public.novara_championship_completions c
      where c.verification_status = 'verified'
      order by c.completion_order asc
      limit 1
    )
  );
$$;


--
-- Name: novara_championship_record_eligible_completion(bigint, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_championship_record_eligible_completion(p_telegram_user_id bigint, p_xp bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_xp is null
     or public.novara_farm_level_from_xp(p_xp) < 100 then
    return;
  end if;

  if not exists (
    select 1
    from public.novara_championship_ip_claims c
    join public.novara_players p using (telegram_user_id)
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where c.telegram_user_id = p_telegram_user_id
      and p.status = 'active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return;
  end if;

  -- One global transaction lock gives all eligible completions a serial order.
  perform pg_catalog.pg_advisory_xact_lock(7429011001);
  insert into public.novara_championship_completions
    (telegram_user_id, xp_at_completion)
  values (p_telegram_user_id, p_xp)
  on conflict (telegram_user_id) do nothing;
end;
$$;


--
-- Name: novara_championship_record_first_completion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_championship_record_first_completion() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.novara_championship_record_eligible_completion(new.telegram_user_id, new.xp);
  return new;
end;
$$;


--
-- Name: novara_claim_mining(bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_claim_mining(p_telegram_user_id bigint, p_claim_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: novara_farm_action(bigint, text, integer, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_action(p_telegram_user_id bigint, p_action text, p_plot_index integer DEFAULT NULL::integer, p_crop_id text DEFAULT NULL::text, p_action_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_crop text; v_cost numeric; v_grow integer; v_harvest integer; v_xp integer; v_total_xp bigint; v_required_level integer; v_season text;
  v_plot public.novara_farm_plots%rowtype; v_balance numeric; v_reward numeric; v_pool numeric; v_used numeric;
  v_response jsonb; v_now timestamptz:=clock_timestamp();
  v_rate_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_rate_count integer;
  v_last_action_at timestamptz;
  v_rate_now timestamptz;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('buy_seed','plant','water','harvest') then
    return jsonb_build_object('ok',false,'code','invalid_action');
  end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n on conflict do nothing;
  -- Farm/plot rows exist before the per-player rate-limit row is inserted.
  v_rate_now:=clock_timestamp();
  insert into public.novara_farm_action_rate_limits(telegram_user_id,action_day,action_count)
    values(p_telegram_user_id,v_rate_day,0) on conflict(telegram_user_id) do nothing;
  select action_day,action_count,last_action_at
    into v_rate_day,v_rate_count,v_last_action_at
    from public.novara_farm_action_rate_limits
    where telegram_user_id=p_telegram_user_id for update;
  if v_rate_day < (v_rate_now at time zone 'UTC')::date then
    update public.novara_farm_action_rate_limits
      set action_day=(v_rate_now at time zone 'UTC')::date,
          action_count=0,last_action_at=null,updated_at=v_rate_now
      where telegram_user_id=p_telegram_user_id;
    v_rate_count:=0;
    v_last_action_at:=null;
  end if;
  if v_rate_count>=10000 then
    return jsonb_build_object('ok',false,'code','field_action_daily_limit','dailyLimit',10000);
  end if;
  if v_last_action_at is not null and v_rate_now-v_last_action_at<interval '250 milliseconds' then
    return jsonb_build_object('ok',false,'code','field_action_rate_limited','retryAfterMs',
      greatest(1,ceil(extract(epoch from (interval '250 milliseconds'-(v_rate_now-v_last_action_at)))*1000)::integer));
  end if;
  v_season:=public.novara_farm_get_season(v_now)->>'name';
  if p_action='buy_seed' then
    if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then return jsonb_build_object('ok',false,'code','invalid_crop'); end if;
    if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','crop_out_of_season','season',v_season); end if;
    v_required_level:=case p_crop_id when 'sunflower' then 1 when 'potato' then 1 when 'rhubarb' then 1 when 'pumpkin' then 2 when 'zucchini' then 2 when 'carrot' then 2 when 'yam' then 2 when 'cabbage' then 3 when 'broccoli' then 3 when 'soybean' then 3 when 'beetroot' then 3 when 'pepper' then 3 when 'cauliflower' then 4 when 'parsnip' then 4 when 'eggplant' then 5 when 'corn' then 5 when 'onion' then 5 when 'radish' then 5 when 'wheat' then 5 when 'turnip' then 6 when 'kale' then 7 when 'artichoke' then 8 when 'barley' then 14 else 100 end;
    select xp into v_total_xp from public.novara_farms where telegram_user_id=p_telegram_user_id;
    if public.novara_farm_level_from_xp(coalesce(v_total_xp,0))<v_required_level then return jsonb_build_object('ok',false,'code','crop_locked','requiredLevel',v_required_level); end if;
    v_cost:=case p_crop_id when 'sunflower' then 0.01 when 'potato' then 0.10 when 'rhubarb' then 0.15 when 'pumpkin' then 0.20 when 'zucchini' then 0.20 when 'carrot' then 0.50 when 'yam' then 0.50 when 'cabbage' then 1.00 when 'broccoli' then 1.00 when 'soybean' then 1.50 when 'beetroot' then 2.00 when 'pepper' then 2.00 when 'cauliflower' then 3.00 when 'parsnip' then 5.00 when 'eggplant' then 6.00 when 'corn' then 7.00 when 'onion' then 7.00 when 'radish' then 7.00 when 'wheat' then 5.00 when 'turnip' then 5.00 when 'kale' then 7.00 when 'artichoke' then 7.00 when 'barley' then 10.00 else 999999 end;
    select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
      into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
    if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
    insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity) values(p_telegram_user_id,p_crop_id,1)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_seeds.quantity+1;
    insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
      values(p_telegram_user_id,-v_cost,'farm_seed_purchase',p_action_id);
  elsif p_action in ('plant','water','harvest') then
    if p_plot_index is null or p_plot_index not between 0 and 15 then return jsonb_build_object('ok',false,'code','invalid_plot'); end if;
    select * into v_plot from public.novara_farm_plots where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index for update;
    if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
    if p_action='plant' then
      if p_crop_id is null or p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object('ok',false,'code','plot_not_empty_or_invalid_crop'); end if;
      v_required_level:=case p_crop_id
        when 'sunflower' then 1 when 'potato' then 1 when 'rhubarb' then 1
        when 'pumpkin' then 2 when 'zucchini' then 2 when 'carrot' then 2 when 'yam' then 2
        when 'cabbage' then 3 when 'broccoli' then 3 when 'soybean' then 3 when 'beetroot' then 3 when 'pepper' then 3
        when 'cauliflower' then 4 when 'parsnip' then 4
        when 'eggplant' then 5 when 'corn' then 5 when 'onion' then 5 when 'radish' then 5 when 'wheat' then 5
        when 'turnip' then 6 when 'kale' then 7 when 'artichoke' then 8 when 'barley' then 14
        else 100 end;
      select xp into v_total_xp from public.novara_farms where telegram_user_id=p_telegram_user_id;
      if public.novara_farm_level_from_xp(coalesce(v_total_xp,0))<v_required_level then
        return jsonb_build_object('ok',false,'code','crop_locked','requiredLevel',v_required_level);
      end if;
      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','crop_out_of_season','season',v_season); end if;
      update public.novara_farm_seeds set quantity=quantity-1 where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
      if not found then return jsonb_build_object('ok',false,'code','seed_unavailable'); end if;
      update public.novara_farm_plots set crop_id=p_crop_id,planted_at=v_now,watered_at=null where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
      perform public.novara_farm_award_xp(p_telegram_user_id,1);
    elsif p_action='water' then
      if v_plot.crop_id is null or v_plot.watered_at is not null then return jsonb_build_object('ok',false,'code','cannot_water'); end if;
      update public.novara_farm_plots set watered_at=v_now where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
      perform public.novara_farm_award_xp(p_telegram_user_id,1);
    else
      v_grow:=case v_plot.crop_id when 'sunflower' then 78 when 'potato' then 390 when 'rhubarb' then 780 when 'pumpkin' then 2340 when 'zucchini' then 2340 when 'carrot' then 4680 when 'yam' then 4680 when 'cabbage' then 9360 when 'broccoli' then 9360 when 'soybean' then 14040 when 'beetroot' then 18720 when 'pepper' then 18720 when 'cauliflower' then 37440 when 'parsnip' then 56160 when 'eggplant' then 74880 when 'corn' then 93600 when 'onion' then 93600 when 'radish' then 112320 when 'wheat' then 112320 when 'turnip' then 112320 when 'kale' then 168480 when 'artichoke' then 168480 when 'barley' then 224640 else 999999 end;
      v_harvest:=case when v_plot.crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then 1 else 0 end;
      v_xp:=case v_plot.crop_id when 'carrot' then 2 else case when v_plot.crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then 1 else 0 end end;
      if v_plot.crop_id is null or v_plot.watered_at is null or v_plot.planted_at+make_interval(secs=>v_grow)>v_now then
        return jsonb_build_object('ok',false,'code','crop_not_ready');
      end if;
      insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_plot.crop_id,v_harvest)
        on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_harvest;
      perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);
      select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
      v_reward:=0; -- Crop harvest stores produce; tokens are paid only when the player sells it.
      if v_reward>0 then
        update public.novara_game_economy set pool_used=pool_used+v_reward,updated_at=v_now where id=1;
        insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
          values(p_telegram_user_id,v_reward,'farm_harvest',p_action_id);
      end if;
      update public.novara_farm_plots set crop_id=null,planted_at=null,watered_at=null where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
    end if;
  end if;
  update public.novara_farm_action_rate_limits
    set action_count=action_count+1,last_action_at=clock_timestamp(),updated_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id;
  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('action',p_action,'ok',true);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,p_action,v_response);
  return v_response;
end;
$$;


--
-- Name: novara_farm_animal_action(bigint, text, text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_animal_action(p_telegram_user_id bigint, p_action text, p_animal_type text, p_animal_id uuid, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_now timestamptz:=clock_timestamp(); v_level integer; v_cost numeric(24,8);
 v_balance numeric(24,8); v_count integer; v_animal public.novara_farm_animals%rowtype;
 v_feed_required integer; v_sunflower integer; v_wheat integer; v_corn integer; v_remaining integer;
 v_product text; v_response jsonb; v_xp integer:=0; v_barn_level integer; v_capacity integer; v_feed integer; v_building_level integer; v_vet_cost numeric;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy','feed','collect','treat') then
  return jsonb_build_object('ok',false,'code','invalid_animal_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(xp) into v_level from public.novara_farms
  where telegram_user_id=p_telegram_user_id for update;

 if p_action='buy' then
  if p_animal_type not in ('chicken','cow','sheep') then return jsonb_build_object('ok',false,'code','invalid_animal'); end if;
  if (p_animal_type='sheep' and v_level<7) or (p_animal_type='cow' and v_level<10) then
   return jsonb_build_object('ok',false,'code','animal_level_required','requiredLevel',case p_animal_type when 'sheep' then 7 else 10 end);
  end if;
  insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  select level into v_barn_level from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
  v_capacity:=10+((v_barn_level-1)*5);
  select count(*) into v_count from public.novara_farm_animals where telegram_user_id=p_telegram_user_id;
  if v_count>=v_capacity then return jsonb_build_object('ok',false,'code','animal_yard_full','maxAnimals',v_capacity); end if;
  v_cost:=case p_animal_type when 'chicken' then 25 when 'sheep' then 75 else 100 end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  insert into public.novara_farm_animals(telegram_user_id,animal_type)
   values(p_telegram_user_id,p_animal_type) returning id into p_animal_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
   values(p_telegram_user_id,-v_cost,'farm_animal_purchase',p_action_id,p_animal_id);

 elsif p_action='feed' then
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals
   where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.mature_at>v_now then return jsonb_build_object('ok',false,'code','animal_not_mature','matureAt',v_animal.mature_at); end if;
  if v_animal.disease_code is not null then return jsonb_build_object('ok',false,'code','animal_needs_treatment','disease',v_animal.disease_code); end if;
  if v_animal.last_fed_at is not null then return jsonb_build_object('ok',false,'code','animal_already_fed','readyAt',v_animal.product_ready_at); end if;
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  select coalesce(quantity,0) into v_feed from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='animal_feed' for update;
  if coalesce(v_feed,0)>=v_feed_required then update public.novara_farm_inventory set quantity=quantity-v_feed_required where telegram_user_id=p_telegram_user_id and item_id='animal_feed';
  elsif v_animal.animal_type='chicken' then
   select coalesce(quantity,0) into v_sunflower from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='sunflower' for update;
   if coalesce(v_sunflower,0)<1 then
    return jsonb_build_object('ok',false,'code','insufficient_feed','required',1,'available',coalesce(v_sunflower,0),'items',jsonb_build_array('sunflower'));
   end if;
   update public.novara_farm_inventory set quantity=quantity-1
    where telegram_user_id=p_telegram_user_id and item_id='sunflower';
  else
   select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
   select coalesce(quantity,0) into v_corn from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
   if coalesce(v_wheat,0)+coalesce(v_corn,0)<v_feed_required then
    return jsonb_build_object('ok',false,'code','insufficient_feed','required',v_feed_required,'available',coalesce(v_wheat,0)+coalesce(v_corn,0),'items',jsonb_build_array('wheat','corn'));
   end if;
   v_remaining:=v_feed_required;
   if coalesce(v_wheat,0)>0 then
    v_count:=least(v_remaining,v_wheat);
    update public.novara_farm_inventory set quantity=quantity-v_count where telegram_user_id=p_telegram_user_id and item_id='wheat';
    v_remaining:=v_remaining-v_count;
   end if;
   if v_remaining>0 then update public.novara_farm_inventory set quantity=quantity-v_remaining
    where telegram_user_id=p_telegram_user_id and item_id='corn'; end if;
  end if;
  select coalesce(level,0) into v_building_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id=case v_animal.animal_type when 'chicken' then 'poultry_coop' when 'cow' then 'dairy_shed' else 'wool_loft' end;
  update public.novara_farm_animals set last_fed_at=v_now,product_ready_at=v_now+case coalesce(v_building_level,0) when 1 then interval '18 hours' when 2 then interval '12 hours' when 3 then interval '8 hours' else interval '24 hours' end where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);

 elsif p_action='collect' then
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.disease_code is not null then return jsonb_build_object('ok',false,'code','animal_needs_treatment','disease',v_animal.disease_code); end if;
  if v_animal.product_ready_at is null or v_animal.product_ready_at>v_now then return jsonb_build_object('ok',false,'code','animal_product_not_ready','readyAt',v_animal.product_ready_at); end if;
  v_product:=case v_animal.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_product,1) on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
  update public.novara_farm_animals set last_fed_at=null,product_ready_at=null where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);
 else
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.disease_code is null then return jsonb_build_object('ok',false,'code','animal_not_sick'); end if;
  select coalesce(level,0) into v_building_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id='vet_clinic';
  v_vet_cost:=case when coalesce(v_building_level,0)>0 then 25 else 50 end;
  select coalesce(quantity,0) into v_feed from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fiber' for update;
  if coalesce(v_feed,0)<1 then return jsonb_build_object('ok',false,'code','vet_supplies_required','item','fiber','required',1); end if;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_vet_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens','required',v_vet_cost); end if;
  update public.novara_farm_inventory set quantity=quantity-1 where telegram_user_id=p_telegram_user_id and item_id='fiber';
  update public.novara_farm_animals set disease_code=null,disease_started_at=null,last_treated_at=v_now where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id) values(p_telegram_user_id,-v_vet_cost,'farm_vet_treatment',p_action_id,p_animal_id);

 end if;

 v_response:=jsonb_build_object('ok',true,'action',p_action,'animalType',p_animal_type,
  'animalId',p_animal_id,'xpAwarded',v_xp,'animals',public.novara_farm_get_animal_state(p_telegram_user_id)->'animals');
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  values(p_action_id,p_telegram_user_id,'animal_'||p_action,v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_assign_animal_sex(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_assign_animal_sex() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare v_f integer; v_m integer;
begin
 select count(*) filter(where sex='female'),count(*) filter(where sex='male') into v_f,v_m
 from public.novara_farm_animals where telegram_user_id=new.telegram_user_id;
 if v_f<=v_m then new.sex:='female'; else new.sex:='male'; end if;
 return new;
end;
$$;


--
-- Name: novara_farm_award_xp(bigint, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_award_xp(p_telegram_user_id bigint, p_requested_xp integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date; v_used integer; v_award integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_requested_xp is null or p_requested_xp not between 1 and 25 then return 0; end if;
  insert into public.novara_farm_xp_daily(telegram_user_id,xp_day,xp_awarded) values(p_telegram_user_id,v_day,0)
    on conflict(telegram_user_id,xp_day) do nothing;
  select xp_awarded into v_used from public.novara_farm_xp_daily
    where telegram_user_id=p_telegram_user_id and xp_day=v_day for update;
  v_award:=least(p_requested_xp,greatest(0,25-v_used));
  if v_award>0 then
    update public.novara_farm_xp_daily set xp_awarded=xp_awarded+v_award,updated_at=clock_timestamp()
      where telegram_user_id=p_telegram_user_id and xp_day=v_day;
    update public.novara_farms set xp=xp+v_award,updated_at=clock_timestamp()
      where telegram_user_id=p_telegram_user_id;
  end if;
  return v_award;
end;
$$;


--
-- Name: novara_farm_breed_animals(bigint, uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_breed_animals(p_telegram_user_id bigint, p_mother_id uuid, p_father_id uuid, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_now timestamptz:=clock_timestamp(); v_m public.novara_farm_animals%rowtype; v_f public.novara_farm_animals%rowtype;
 v_barn integer; v_count integer; v_balance numeric(24,8); v_baby uuid; v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_mother_id is null or p_father_id is null or p_mother_id=p_father_id
 then return jsonb_build_object('ok',false,'code','invalid_breeding_request'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
 then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 select * into v_m from public.novara_farm_animals where id=p_mother_id and telegram_user_id=p_telegram_user_id for update;
 select * into v_f from public.novara_farm_animals where id=p_father_id and telegram_user_id=p_telegram_user_id for update;
 if not found or v_m.id is null or v_f.id is null then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
 if v_m.sex<>'female' or v_f.sex<>'male' or v_m.animal_type<>v_f.animal_type then
  return jsonb_build_object('ok',false,'code','breeding_pair_invalid');
 end if;
 if v_m.mature_at>v_now or v_f.mature_at>v_now then return jsonb_build_object('ok',false,'code','animal_not_mature'); end if;
 if coalesce(v_m.breeding_ready_at,'-infinity'::timestamptz)>v_now or coalesce(v_f.breeding_ready_at,'-infinity'::timestamptz)>v_now
 then return jsonb_build_object('ok',false,'code','breeding_cooldown'); end if;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
 select count(*) into v_count from public.novara_farm_animals where telegram_user_id=p_telegram_user_id;
 if v_count>=10+(v_barn-1)*5 then return jsonb_build_object('ok',false,'code','animal_yard_full','maxAnimals',10+(v_barn-1)*5); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<50 then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
 insert into public.novara_farm_animals(telegram_user_id,animal_type,sex,mature_at,mother_id,father_id)
 values(p_telegram_user_id,v_m.animal_type,case when random()<0.5 then 'female' else 'male' end,v_now+interval '7 days',v_m.id,v_f.id)
 returning id into v_baby;
 update public.novara_farm_animals set breeding_ready_at=v_now+interval '7 days' where id in (v_m.id,v_f.id);
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
 values(p_telegram_user_id,-50,'farm_animal_breeding',p_action_id,v_baby);
 v_response:=jsonb_build_object('ok',true,'babyId',v_baby,'maturesAt',v_now+interval '7 days','breedingCooldownHours',168);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'animal_breed',v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_claim_chore(bigint, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_claim_chore(p_telegram_user_id bigint, p_chore_id text, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date; v_count integer; v_xp integer := 1; v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_chore_id not in ('plant','water','harvest') or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
        and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_chore_claim'); end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  select count(*) into v_count from public.novara_farm_actions
    where telegram_user_id=p_telegram_user_id and action_type=p_chore_id
      and created_at >= (v_day::timestamp at time zone 'UTC') and created_at < ((v_day+1)::timestamp at time zone 'UTC');
  if v_count<1 then return jsonb_build_object('ok',false,'code','chore_not_complete'); end if;
  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object('ok',false,'code','xp_daily_cap_reached'); end if;
  insert into public.novara_farm_daily_chore_claims(telegram_user_id,task_day,chore_id,action_id,xp_awarded)
    values(p_telegram_user_id,v_day,p_chore_id,p_action_id,v_xp)
    on conflict(telegram_user_id,task_day,chore_id) do nothing;
  if not found then return jsonb_build_object('ok',false,'code','chore_already_claimed'); end if;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);
  v_response:=jsonb_build_object('ok',true,'action','chore_claimed','choreId',p_chore_id,'xpReward',v_xp);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'chore_claim',v_response);
  return v_response;
end;
$$;


--
-- Name: novara_farm_claim_daily_token_reward(bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_day date := (clock_timestamp() at time zone 'UTC')::date;
 v_level integer;
 v_schedule public.novara_farm_daily_reward_schedules%rowtype;
 v_reward numeric(24,8);
 v_pool numeric(24,8);
 v_used numeric(24,8);
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then return jsonb_build_object('ok',false,'code','invalid_daily_reward_claim'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
  and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_daily_token_claims where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  return jsonb_build_object('ok',true,'duplicate',true,'code','already_claimed');
 end if;
 if exists(select 1 from public.novara_farm_daily_token_claims where telegram_user_id=p_telegram_user_id and reward_day=v_day) then
  return jsonb_build_object('ok',false,'code','daily_reward_already_claimed');
 end if;
 select public.novara_farm_level_from_xp(f.xp) into v_level from public.novara_farms f where f.telegram_user_id=p_telegram_user_id for update;
 if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
 if (select count(*) from public.novara_farm_daily_chore_claims c where c.telegram_user_id=p_telegram_user_id and c.task_day=v_day)<3 then
  return jsonb_build_object('ok',false,'code','daily_chores_incomplete');
 end if;
 if (select count(*) from public.novara_farm_daily_deliveries d where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day and d.completed_at is not null) <
  (case when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4 when v_level<=75 then 5 else 6 end) then
  return jsonb_build_object('ok',false,'code','daily_deliveries_incomplete');
 end if;
 select * into v_schedule from public.novara_farm_daily_reward_schedules s
  where s.active=true and s.valid_from<=clock_timestamp() and (s.valid_until is null or s.valid_until>clock_timestamp()) for share;
 if not found then return jsonb_build_object('ok',false,'code','daily_reward_not_configured'); end if;
 v_reward:=case when v_level<=10 then v_schedule.reward_level_1_10 when v_level<=25 then v_schedule.reward_level_11_25
  when v_level<=50 then v_schedule.reward_level_26_50 when v_level<=75 then v_schedule.reward_level_51_75
  else v_schedule.reward_level_76_100 end;
 if v_reward is null or v_reward<=0 then return jsonb_build_object('ok',false,'code','daily_reward_not_configured'); end if;
 select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
 if not found or v_pool-v_used<v_reward then return jsonb_build_object('ok',false,'code','game_reward_pool_exhausted'); end if;
 insert into public.novara_farm_daily_token_claims(telegram_user_id,reward_day,schedule_version,level_at_claim,reward_amount,action_id)
  values(p_telegram_user_id,v_day,v_schedule.version,v_level,v_reward,p_action_id);
 update public.novara_game_economy set pool_used=pool_used+v_reward,updated_at=clock_timestamp() where id=1 and game_pool-pool_used>=v_reward;
 if not found then raise exception 'game_reward_pool_reservation_failed'; end if;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
  values(p_telegram_user_id,v_reward,'farm_daily_task_reward',p_action_id,p_action_id);
 return jsonb_build_object('ok',true,'action','daily_token_reward_claimed','rewardDay',v_day,'scheduleVersion',v_schedule.version,'level',v_level,'reward',v_reward);
end;
$$;


--
-- Name: FUNCTION novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid) IS 'One UTC-day Farming token reward after all three daily chores and level-band delivery quota; active schedule and capped shared pool required. Migration activates no schedule.';


--
-- Name: novara_farm_claim_delivery(bigint, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date; v_task public.novara_farm_daily_deliveries%rowtype;
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_order_no not between 1 and 6 or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
        and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_delivery_claim'); end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  select * into v_task from public.novara_farm_daily_deliveries
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no for update;
  if not found then return jsonb_build_object('ok',false,'code','delivery_not_found'); end if;
  if v_task.quantity<>1 then return jsonb_build_object('ok',false,'code','delivery_board_refresh_required'); end if;
  if v_task.completed_at is not null then return jsonb_build_object('ok',false,'code','delivery_already_claimed'); end if;
  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object('ok',false,'code','xp_daily_cap_reached'); end if;
  update public.novara_farm_inventory set quantity=quantity-v_task.quantity
    where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity>=v_task.quantity;
  if not found then return jsonb_build_object('ok',false,'code','delivery_items_missing','requiredItem',v_task.item_id,'requiredQuantity',v_task.quantity); end if;
  delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity=0;
  update public.novara_farm_daily_deliveries set completed_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_task.xp_reward);
  v_response:=jsonb_build_object('ok',true,'action','delivery_claimed','orderNo',p_order_no,
    'itemId',v_task.item_id,'quantity',v_task.quantity,'xpReward',v_task.xp_reward);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'delivery_claim',v_response);
  return v_response;
end;
$$;


--
-- Name: novara_farm_cook(bigint, text, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_cook(p_telegram_user_id bigint, p_recipe_id text, p_quantity integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_level integer;
 v_recipe jsonb;
 v_ingredient record;
 v_response jsonb;
 v_name text;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
   or p_quantity is null or p_quantity not between 1 and 5
   or p_recipe_id is null or p_recipe_id not in ('vegetable_stew','fruit_salad','farmhouse_omelette') then
  return jsonb_build_object('ok',false,'code','invalid_cooking_action');
 end if;
 if not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null
   and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_cook_actions where action_id=p_action_id) then
  if exists(select 1 from public.novara_farm_cook_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_cook_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
  end if;
  return jsonb_build_object('ok',false,'code','action_id_conflict');
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(xp) into v_level
  from public.novara_farms where telegram_user_id=p_telegram_user_id for update;

 v_recipe:=case p_recipe_id
  when 'vegetable_stew' then jsonb_build_object('level',3,'name','Vegetable Stew','ingredients',jsonb_build_object('potato',2,'carrot',1,'tomato',1))
  when 'fruit_salad' then jsonb_build_object('level',5,'name','Orchard Fruit Salad','ingredients',jsonb_build_object('apple',1,'banana',1,'orange',1))
  else jsonb_build_object('level',7,'name','Farmhouse Omelette','ingredients',jsonb_build_object('egg',2,'tomato',1,'onion',1))
 end;
 if v_level<(v_recipe->>'level')::integer then
  return jsonb_build_object('ok',false,'code','recipe_level_required','requiredLevel',(v_recipe->>'level')::integer);
 end if;

 -- Lock and validate every ingredient before changing any quantity.
 for v_ingredient in select key as item_id,value::integer*p_quantity as required
  from jsonb_each_text(v_recipe->'ingredients') order by key
 loop
  perform 1 from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id for update;
  if coalesce((select quantity from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id),0)<v_ingredient.required then
   return jsonb_build_object('ok',false,'code','insufficient_ingredients',
    'itemId',v_ingredient.item_id,'required',v_ingredient.required);
  end if;
 end loop;
 for v_ingredient in select key as item_id,value::integer*p_quantity as required
  from jsonb_each_text(v_recipe->'ingredients')
 loop
  update public.novara_farm_inventory set quantity=quantity-v_ingredient.required
   where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id;
 end loop;
 delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and quantity=0;

 insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  values(p_telegram_user_id,p_recipe_id,p_quantity)
  on conflict(telegram_user_id,item_id) do update
   set quantity=public.novara_farm_inventory.quantity+excluded.quantity;

 v_name:=v_recipe->>'name';
 v_response:=jsonb_build_object('ok',true,'action','cooked','recipeId',p_recipe_id,
  'recipeName',v_name,'quantity',p_quantity,'ingredients',v_recipe->'ingredients');
 insert into public.novara_farm_cook_actions(action_id,telegram_user_id,response)
  values(p_action_id,p_telegram_user_id,v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_crop_seasons(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_crop_seasons(p_crop_id text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
 select case p_crop_id
  when 'sunflower' then array['Spring','Summer']::text[]
  when 'potato' then array['Summer','Autumn','Winter']::text[]
  when 'rhubarb' then array['Spring']::text[]
  when 'pumpkin' then array['Autumn']::text[]
  when 'zucchini' then array['Summer']::text[]
  when 'carrot' then array['Spring','Autumn']::text[]
  when 'yam' then array['Autumn']::text[]
  when 'cabbage' then array['Spring','Winter']::text[]
  when 'broccoli' then array['Autumn']::text[]
  when 'soybean' then array['Spring','Autumn']::text[]
  when 'beetroot' then array['Summer','Winter']::text[]
  when 'pepper' then array['Summer']::text[]
  when 'cauliflower' then array['Summer','Winter']::text[]
  when 'parsnip' then array['Winter']::text[]
  when 'eggplant' then array['Summer']::text[]
  when 'corn' then array['Spring']::text[]
  when 'onion' then array['Winter']::text[]
  when 'radish' then array['Summer']::text[]
  when 'wheat' then array['Spring','Summer','Autumn','Winter']::text[]
  when 'turnip' then array['Winter']::text[]
  when 'kale' then array['Spring','Winter']::text[]
  when 'artichoke' then array['Autumn']::text[]
  when 'barley' then array['Spring','Autumn']::text[]
  when 'tomato' then array['Spring','Autumn']::text[]
  when 'lemon' then array['Summer','Winter']::text[]
  when 'blueberry' then array['Spring','Winter']::text[]
  when 'orange' then array['Spring','Summer']::text[]
  when 'apple' then array['Autumn','Winter']::text[]
  when 'banana' then array['Summer','Autumn']::text[]
  else array[]::text[]
 end;
$$;


--
-- Name: novara_farm_daily_delivery_crop(integer, text, bigint, date, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_daily_delivery_crop(p_level integer, p_season text, p_telegram_user_id bigint, p_task_day date, p_order_no integer) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with eligible as (
    select c.crop_id
    from (values
      ('sunflower',1,0.01::numeric),('potato',1,0.10),('rhubarb',1,0.15),
      ('pumpkin',2,0.20),('zucchini',2,0.20),('carrot',2,0.50),('yam',2,0.50),
      ('cabbage',3,1.00),('broccoli',3,1.00),('soybean',3,1.50),('beetroot',3,2.00),('pepper',3,2.00),
      ('cauliflower',4,3.00),('parsnip',4,5.00),
      ('eggplant',5,6.00),('corn',5,7.00),('onion',5,7.00),('radish',5,7.00),('wheat',5,5.00),
      ('turnip',6,5.00),('kale',7,7.00),('artichoke',8,7.00),('barley',14,10.00)
    ) as c(crop_id,required_level,seed_cost)
    where c.required_level <= greatest(1,least(100,p_level))
      and c.seed_cost <= case
        when p_level<=10 then 0.20
        when p_level<=25 then 0.30
        when p_level<=50 then 0.50
        when p_level<=75 then 0.75
        else 1.00
      end
      and p_season = any(public.novara_farm_crop_seasons(c.crop_id))
  ), pool as (
    select array_agg(crop_id order by crop_id) as crop_ids from eligible
  )
  select case when cardinality(crop_ids)=0 then null
    else crop_ids[
      (mod(abs(hashtext(
        p_telegram_user_id::text || ':' || p_task_day::text || ':' || p_order_no::text
      ))::bigint,cardinality(crop_ids)) + 1)::integer
    ] end
  from pool;
$$;


--
-- Name: novara_farm_fishing_action(bigint, text, text, integer, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_fishing_action(p_telegram_user_id bigint, p_action text, p_habitat text, p_quantity integer, p_cast_id uuid, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_now timestamptz:=clock_timestamp();
 v_bite_at timestamptz;
 v_cost numeric(24,8);
 v_balance numeric(24,8);
 v_rod integer;
 v_bait integer;
 v_cast public.novara_farm_fishing_casts%rowtype;
 v_fish text;
 v_response jsonb;
 v_xp integer:=0;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy_rod','repair_rod','buy_bait','cast','reel') then
  return jsonb_build_object('ok',false,'code','invalid_fishing_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 if p_action in ('cast','reel') and p_habitat is not null and p_habitat not in ('pond','river','woodland-water') then
  return jsonb_build_object('ok',false,'code','invalid_fishing_habitat');
 end if;
 if p_action='buy_bait' and (p_quantity is null or p_quantity not between 1 and 20) then
  return jsonb_build_object('ok',false,'code','invalid_bait_quantity');
 end if;

 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 v_now:=clock_timestamp();
 if exists(select 1 from public.novara_farm_fishing_actions where action_id=p_action_id) then
  if exists(select 1 from public.novara_farm_fishing_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_fishing_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
  end if;
  return jsonb_build_object('ok',false,'code','action_id_conflict');
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;

 if p_action in ('buy_rod','repair_rod','buy_bait') then
  v_cost:=case p_action when 'buy_rod' then 20 when 'repair_rod' then 5 else p_quantity::numeric end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
   into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;

  if p_action='buy_rod' then
   if exists(select 1 from public.novara_farm_fishing_gear where telegram_user_id=p_telegram_user_id) then
    return jsonb_build_object('ok',false,'code','fishing_rod_already_owned');
   end if;
   insert into public.novara_farm_fishing_gear(telegram_user_id,rod_durability)
    values(p_telegram_user_id,30);
  elsif p_action='repair_rod' then
   select rod_durability into v_rod from public.novara_farm_fishing_gear
    where telegram_user_id=p_telegram_user_id for update;
   if not found then return jsonb_build_object('ok',false,'code','fishing_rod_required'); end if;
   if v_rod>=30 then return jsonb_build_object('ok',false,'code','fishing_rod_at_full_durability'); end if;
   update public.novara_farm_fishing_gear set rod_durability=least(30,rod_durability+10),updated_at=v_now
    where telegram_user_id=p_telegram_user_id;
  else
   insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'fishing_bait',p_quantity)
    on conflict(telegram_user_id,item_id) do update
     set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  end if;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_fishing_purchase',p_action_id);

  v_response:=jsonb_build_object('ok',true,'action',p_action,'cost',v_cost);
 elsif p_action='cast' then
  if p_habitat is null then return jsonb_build_object('ok',false,'code','fishing_habitat_required'); end if;
  select rod_durability into v_rod from public.novara_farm_fishing_gear
   where telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','fishing_rod_required'); end if;
  if v_rod<=0 then return jsonb_build_object('ok',false,'code','fishing_rod_needs_repair'); end if;
  if exists(select 1 from public.novara_farm_fishing_casts where telegram_user_id=p_telegram_user_id and status='pending' and expires_at>v_now) then
   return jsonb_build_object('ok',false,'code','fishing_cast_already_active');
  end if;
  update public.novara_farm_fishing_casts set status='missed'
   where telegram_user_id=p_telegram_user_id and status='pending' and expires_at<=v_now;
  select quantity into v_bait from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='fishing_bait' for update;
  if coalesce(v_bait,0)<=0 then return jsonb_build_object('ok',false,'code','fishing_bait_required'); end if;

  update public.novara_farm_inventory set quantity=quantity-1
   where telegram_user_id=p_telegram_user_id and item_id='fishing_bait';
  delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fishing_bait' and quantity=0;
  update public.novara_farm_fishing_gear set rod_durability=rod_durability-1,updated_at=v_now
   where telegram_user_id=p_telegram_user_id;

  if p_habitat='pond' then
   v_fish:=case when random()<0.78 then 'silver_minnow' else 'sunscale_perch' end;
  elsif p_habitat='river' then
   v_fish:=case when random()<0.72 then 'reed_carp' else 'blueglass_trout' end;
  else
   v_fish:=case when random()<0.04 then 'moonfin_koi' else null end;
  end if;
  v_bite_at:=v_now+make_interval(secs=>4+floor(random()*9)::integer);
  insert into public.novara_farm_fishing_casts(telegram_user_id,habitat,fish_id,bite_at,expires_at)
   values(p_telegram_user_id,p_habitat,v_fish,v_bite_at,v_bite_at+interval '2 seconds')
   returning id,bite_at,expires_at into v_cast.id,v_cast.bite_at,v_cast.expires_at;
  v_response:=jsonb_build_object('ok',true,'action','cast','castId',v_cast.id,
   'biteAt',v_cast.bite_at,'expiresAt',v_cast.expires_at,'baitConsumed',1,'rodDurability',v_rod-1);
 elsif p_action='reel' then
  if p_cast_id is null then return jsonb_build_object('ok',false,'code','fishing_cast_id_required'); end if;
  select * into v_cast from public.novara_farm_fishing_casts
   where id=p_cast_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','fishing_cast_not_found'); end if;
  if v_cast.status<>'pending' then return jsonb_build_object('ok',false,'code','fishing_cast_already_resolved'); end if;
  if v_now<v_cast.bite_at then return jsonb_build_object('ok',false,'code','fishing_bite_not_ready','biteAt',v_cast.bite_at); end if;
  if v_now>v_cast.expires_at or v_cast.fish_id is null then
   update public.novara_farm_fishing_casts set status='missed' where id=p_cast_id;
   v_response:=jsonb_build_object('ok',false,'code','fish_escaped','action','reel');
  else
   update public.novara_farm_fishing_casts set status='caught' where id=p_cast_id;
   insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,v_cast.fish_id,1)
    on conflict(telegram_user_id,item_id) do update
     set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
   v_xp:=case v_cast.fish_id when 'moonfin_koi' then 5 when 'blueglass_trout' then 3 else 2 end;
   v_xp:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);
   v_response:=jsonb_build_object('ok',true,'action','caught','fishId',v_cast.fish_id,'xpAwarded',v_xp,'habitat',v_cast.habitat);
  end if;
 end if;

 insert into public.novara_farm_fishing_actions(action_id,telegram_user_id,response)
  values(p_action_id,p_telegram_user_id,v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_fruit_action(bigint, text, integer, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_fruit_action(p_telegram_user_id bigint, p_action text, p_plot_index integer DEFAULT NULL::integer, p_crop_id text DEFAULT NULL::text, p_action_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_plot public.novara_farm_fruit_plots%rowtype;
 v_balance numeric(24,8); v_cost numeric(24,8); v_level integer; v_required_level integer;
 v_season text; v_count integer; v_first_harvest_seconds integer; v_regrowth_seconds integer; v_response jsonb; v_now timestamptz:=clock_timestamp();
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
   or p_action not in ('buy_seed','plant','water','harvest') then
   return jsonb_build_object('ok',false,'code','invalid_fruit_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
   where p.telegram_user_id=p_telegram_user_id and p.status='active'
    and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
   return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 insert into public.novara_farm_fruit_plots(telegram_user_id,plot_index)
   select p_telegram_user_id,n from generate_series(0,3) n on conflict do nothing;
 v_season:=public.novara_farm_get_season(v_now)->>'name';
 select public.novara_farm_level_from_xp(xp) into v_level from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
 if p_action='buy_seed' then
   if p_crop_id not in ('tomato','lemon','blueberry','orange','apple','banana') then return jsonb_build_object('ok',false,'code','invalid_fruit'); end if;
   if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','fruit_out_of_season','season',v_season); end if;
   v_required_level:=case p_crop_id when 'tomato' then 13 when 'lemon' then 20 when 'blueberry' then 25 when 'orange' then 30 when 'apple' then 35 when 'banana' then 40 end;
   if v_level < v_required_level then
     return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_required_level,'currentXpLevel',v_level);
   end if;
   v_cost:=case p_crop_id when 'tomato' then 5 when 'lemon' then 8 when 'blueberry' then 10 when 'orange' then 12 when 'apple' then 15 when 'banana' then 18 end;
   select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
     from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
   if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
   insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity) values(p_telegram_user_id,p_crop_id,1)
    on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_seeds.quantity+1;
   insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
    values(p_telegram_user_id,-v_cost,'farm_seed_purchase',p_action_id);
 elsif p_action in ('plant','water','harvest') then
   if p_plot_index is null or p_plot_index not between 0 and 3 then return jsonb_build_object('ok',false,'code','invalid_fruit_plot'); end if;
   select * into v_plot from public.novara_farm_fruit_plots where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index for update;
   if not found then return jsonb_build_object('ok',false,'code','fruit_patch_not_found'); end if;
   if p_action='plant' then
     if p_crop_id not in ('tomato','lemon','blueberry','orange','apple','banana') or v_plot.crop_id is not null then
       return jsonb_build_object('ok',false,'code','fruit_plot_not_empty_or_invalid');
     end if;
     if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','fruit_out_of_season','season',v_season); end if;
     v_required_level:=case p_crop_id when 'tomato' then 13 when 'lemon' then 20 when 'blueberry' then 25 when 'orange' then 30 when 'apple' then 35 when 'banana' then 40 end;
     if v_level < v_required_level then
       return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_required_level,'currentXpLevel',v_level);
     end if;
     select first_harvest_seconds,regrowth_seconds into v_first_harvest_seconds,v_regrowth_seconds
       from public.novara_farm_fruit_timing_config where crop_id=p_crop_id and active=true;
     if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if;
     update public.novara_farm_seeds set quantity=quantity-1
       where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
     if not found then return jsonb_build_object('ok',false,'code','fruit_seed_unavailable'); end if;
     v_count:=3+floor(random()*3)::integer;
     update public.novara_farm_fruit_plots set crop_id=p_crop_id,planted_at=v_now,watered_at=null,
       next_harvest_at=v_now+make_interval(secs=>v_first_harvest_seconds),harvests_remaining=v_count
       where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
   elsif p_action='water' then
     if v_plot.crop_id is null or v_plot.watered_at is not null then return jsonb_build_object('ok',false,'code','cannot_water_fruit'); end if;
     update public.novara_farm_fruit_plots set watered_at=v_now where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
   else
     if v_plot.crop_id is null or v_plot.watered_at is null or v_plot.next_harvest_at>v_now then
       return jsonb_build_object('ok',false,'code','fruit_not_ready');
     end if;
     if v_plot.harvests_remaining>1 then
       select regrowth_seconds into v_regrowth_seconds from public.novara_farm_fruit_timing_config
         where crop_id=v_plot.crop_id and active=true;
       if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if;
     end if;
     insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
       values(p_telegram_user_id,v_plot.crop_id,1)
       on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
     if v_plot.harvests_remaining>1 then
       update public.novara_farm_fruit_plots set harvests_remaining=harvests_remaining-1,
         next_harvest_at=v_now+make_interval(secs=>v_regrowth_seconds)
         where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
     else
       update public.novara_farm_fruit_plots set crop_id=null,planted_at=null,watered_at=null,
         next_harvest_at=null,harvests_remaining=0
         where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
     end if;
   end if;
 end if;
 v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('ok',true,'action',p_action);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
   values(p_action_id,p_telegram_user_id,'fruit_'||p_action,v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_get_animal_state(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_animal_state(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_now timestamptz:=clock_timestamp();
 v_today date:=(v_now at time zone 'UTC')::date;
 v_barn integer;
 v_buildings jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id;
 update public.novara_farm_animals a
 set disease_code=case when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||v_today::text),1,3))::bit(12)::int)<62 then 'seasonal_fever' else null end,
     disease_started_at=case when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||v_today::text),1,3))::bit(12)::int)<62 then v_now else null end,
     last_health_check_on=v_today
 where a.telegram_user_id=p_telegram_user_id and a.last_health_check_on<v_today
   and a.mature_at<=v_now and a.disease_code is null
   and (a.last_treated_at is null or (a.last_treated_at at time zone 'UTC')::date<v_today);
 select coalesce(jsonb_object_agg(building_id,jsonb_build_object('level',level,'updatedAt',updated_at)),'{}'::jsonb)
 into v_buildings from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id;
 return jsonb_build_object('ok',true,'animals',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',a.id,'type',a.animal_type,'sex',a.sex,'matureAt',a.mature_at,
   'mature',a.mature_at<=v_now,'motherId',a.mother_id,'fatherId',a.father_id,
   'breedReadyAt',a.breeding_ready_at,'disease',a.disease_code,'sick',a.disease_code is not null,
   'lastTreatedAt',a.last_treated_at,'fedAt',a.last_fed_at,'readyAt',a.product_ready_at,
   'productReady',a.product_ready_at is not null and a.product_ready_at<=v_now,
   'needsFeed',a.last_fed_at is null and a.mature_at<=v_now,
   'product',case a.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end
  ) order by a.created_at,a.id) from public.novara_farm_animals a where a.telegram_user_id=p_telegram_user_id
 ),'[]'::jsonb),'barnLevel',v_barn,'maxAnimals',10+(v_barn-1)*5,'buildings',v_buildings);
end;
$$;


--
-- Name: FUNCTION novara_farm_get_animal_state(p_telegram_user_id bigint); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.novara_farm_get_animal_state(p_telegram_user_id bigint) IS 'Returns animal state and performs deterministic daily health checks using UTC; a treated animal is not rechecked on the same UTC day.';


--
-- Name: novara_farm_get_daily_board(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_daily_board(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_level integer;
  v_order_count integer;
  v_season text;
  v_deliveries jsonb;
  v_chores jsonb;
  v_plant integer;
  v_water integer;
  v_harvest integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null
      and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  select public.novara_farm_level_from_xp(xp) into v_level
    from public.novara_farms where telegram_user_id=p_telegram_user_id;
  v_order_count := case
    when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4
    when v_level<=75 then 5 else 6 end;
  v_season := public.novara_farm_get_season(clock_timestamp())->>'name';

  delete from public.novara_farm_daily_deliveries d
  where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day
    and d.completed_at is null
    and (
      d.order_no>v_order_count or d.quantity<>1
      or not exists (
        select 1 from public.novara_farm_daily_delivery_crop(
          v_level,v_season,p_telegram_user_id,v_day,d.order_no
        ) eligible_crop
        where eligible_crop=d.item_id
      )
    );

  insert into public.novara_farm_daily_deliveries
    (telegram_user_id,task_day,order_no,item_id,quantity,xp_reward)
  select p_telegram_user_id,v_day,n,
    public.novara_farm_daily_delivery_crop(v_level,v_season,p_telegram_user_id,v_day,n),
    1,
    case when n in (3,6) then 2 else 1 end
  from generate_series(1,v_order_count) n
  where public.novara_farm_daily_delivery_crop(v_level,v_season,p_telegram_user_id,v_day,n) is not null
  on conflict(telegram_user_id,task_day,order_no) do nothing;

  select coalesce(jsonb_agg(jsonb_build_object(
    'orderNo',d.order_no,'itemId',d.item_id,'quantity',d.quantity,
    'xpReward',d.xp_reward,'completed',d.completed_at is not null
  ) order by d.order_no),'[]'::jsonb)
  into v_deliveries
  from public.novara_farm_daily_deliveries d
  where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day;

  select count(*) filter(where action_type='plant'),
         count(*) filter(where action_type='water'),
         count(*) filter(where action_type='harvest')
    into v_plant,v_water,v_harvest
  from public.novara_farm_actions
  where telegram_user_id=p_telegram_user_id
    and created_at >= (v_day::timestamp at time zone 'UTC')
    and created_at < ((v_day+1)::timestamp at time zone 'UTC');

  select coalesce(jsonb_agg(jsonb_build_object(
    'choreId',c.chore_id,'title',c.title,'target',1,
    'progress',c.progress,'xpReward',1,'claimed',c.claimed
  ) order by c.sort_order),'[]'::jsonb)
  into v_chores
  from (
    select 'plant'::text chore_id,'Plant a seed'::text title,least(1,v_plant)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='plant') claimed,1 sort_order
    union all
    select 'water','Water a crop',least(1,v_water)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='water'),2
    union all
    select 'harvest','Harvest a crop',least(1,v_harvest)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='harvest'),3
  ) c;

  return jsonb_build_object('ok',true,'taskDay',v_day,'season',v_season,
    'deliveryOrderCount',v_order_count,'deliveries',v_deliveries,'chores',v_chores);
end;
$$;


--
-- Name: novara_farm_get_fishing_state(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_fishing_state(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_rod integer;
 v_bait integer;
 v_cast jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select rod_durability into v_rod from public.novara_farm_fishing_gear where telegram_user_id=p_telegram_user_id;
 select coalesce(quantity,0) into v_bait from public.novara_farm_inventory
  where telegram_user_id=p_telegram_user_id and item_id='fishing_bait';
 select jsonb_build_object('castId',id,'habitat',habitat,'biteAt',bite_at,'expiresAt',expires_at)
  into v_cast from public.novara_farm_fishing_casts
  where telegram_user_id=p_telegram_user_id and status='pending' and expires_at>clock_timestamp()
  order by created_at desc limit 1;

 return jsonb_build_object(
  'ok',true,
  'fishing',jsonb_build_object(
   'rodOwned',v_rod is not null,
   'rodDurability',coalesce(v_rod,0),
   'rodMaxDurability',30,
   'bait',coalesce(v_bait,0),
   'activeCast',coalesce(v_cast,'null'::jsonb),
   'habitats',jsonb_build_array('pond','river','woodland-water')
  )
 );
end;
$$;


--
-- Name: novara_farm_get_progression(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_progression(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_farm public.novara_farms%rowtype;
 v_level integer;
 v_need bigint;
 v_used bigint:=0;
 v_daily numeric(24,8);
 v_cost numeric(24,8);
 v_version text;
 v_today date := (clock_timestamp() at time zone 'UTC')::date;
 v_today_xp integer := 0;
 v_daily_reward_active boolean:=false;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120
   and p.age_attested_at is not null and b.revoked_at is null
 ) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;

 select * into v_farm
 from public.novara_farms
 where telegram_user_id=p_telegram_user_id;
 if not found then
  return jsonb_build_object('ok',false,'code','farm_not_found');
 end if;

 v_level:=public.novara_farm_level_from_xp(v_farm.xp);
 if v_level<100 then
  v_need:=public.novara_farm_xp_required(v_level);
  select coalesce(sum(public.novara_farm_xp_required(n)),0)
   into v_used from generate_series(1,v_level-1) n;
 end if;

 select coalesce(x.xp_awarded,0)
 into v_today_xp
 from public.novara_farm_xp_daily x
 where x.telegram_user_id=p_telegram_user_id and x.xp_day=v_today;

 select c.max_daily_net_earnings,c.config_version
 into v_daily,v_version
 from public.novara_farm_land_economy_config c
 join public.novara_farm_daily_reward_schedules s
  on s.version=c.reward_schedule_version
  and s.active=true
  and s.valid_from<=clock_timestamp()
  and (s.valid_until is null or s.valid_until>clock_timestamp())
 where c.destination_land_level=v_farm.land_level+1 and c.active=true;

 if v_daily is not null and v_daily>0 and v_version is not null then
  v_cost:=ceil(45*v_daily);
 end if;

 select exists(
  select 1 from public.novara_farm_daily_reward_schedules s
  where s.active=true
   and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp())
 ) into v_daily_reward_active;

 return jsonb_build_object(
  'ok',true,
  'xp',v_farm.xp,
  'xpLevel',v_level,
  'xpIntoLevel',greatest(0,v_farm.xp-v_used),
  'xpToNextLevel',case when v_level<100 then v_need else 0 end,
  'xpDailyCap',25,
  'xpEarnedToday',coalesce(v_today_xp,0),
  'xpRemainingToday',greatest(0,25-coalesce(v_today_xp,0)),
  'landLevel',v_farm.land_level,
  'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
  'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
  'landUpgradeConfigured',v_cost is not null,
  'landUpgradeCost',v_cost::text,
  'landUpgradeConfigVersion',v_version,
  'dailyTokenRewardConfigured',v_daily_reward_active
 );
end;
$$;


--
-- Name: novara_farm_get_season(timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_season(p_at timestamp with time zone DEFAULT clock_timestamp()) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
 with clock as (
  select p_at as server_time,
   floor(extract(epoch from (p_at-timestamptz '2026-12-07 00:00:00+00'))/604800)::bigint as week_index
 ), season as (
  select server_time,week_index,
   mod(mod(week_index,4)+4,4)::integer as season_index,
   timestamptz '2026-12-07 00:00:00+00'+(week_index*interval '7 days') as starts_at
  from clock
 )
 select jsonb_build_object(
  'name',(array['Spring','Summer','Autumn','Winter'])[(season_index+1)],
  'day',(floor(extract(epoch from (server_time-starts_at))/86400)::integer+1),
  'week',(week_index+1),
  'timezone','UTC',
  'serverTime',server_time,
  'startsAt',starts_at,
  'nextSeason',(array['Spring','Summer','Autumn','Winter'])[((season_index+1)%4)+1],
  'nextSeasonAt',starts_at+interval '7 days'
 ) from season;
$$;


--
-- Name: novara_farm_get_state(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_state(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_balance numeric(24,8);
  v_farm public.novara_farms%rowtype;
  v_plots jsonb;
  v_seeds jsonb;
  v_inventory jsonb;
  v_market jsonb; v_fruit_plots jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
    select 1
    from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id
      and p.status='active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;

  insert into public.novara_farms(telegram_user_id)
    values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n
    on conflict do nothing;

  insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'sunflower',2)
    on conflict do nothing;

  select * into v_farm from public.novara_farms
    where telegram_user_id=p_telegram_user_id;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
    into v_balance
    from public.novara_token_ledger
    where beneficiary_user_id=p_telegram_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,
    'watered',watered_at is not null
  ) order by plot_index),'[]'::jsonb)
    into v_plots
    from public.novara_farm_plots
    where telegram_user_id=p_telegram_user_id;

  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb)
    into v_seeds from public.novara_farm_seeds
    where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb)
    into v_inventory from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'itemId',l.item_id,'quantity',l.quantity,
    'priceEach',l.price_each,'createdAt',l.created_at,
    'sellerName',coalesce(p.display_name,'NOVARA Farmer'),
    'isMine',(l.seller_user_id=p_telegram_user_id)
  ) order by l.created_at desc),'[]'::jsonb)
    into v_market
    from public.novara_farm_market_listings l
    join public.novara_players p on p.telegram_user_id=l.seller_user_id
    where l.status='active' and l.expires_at>now();

  insert into public.novara_farm_fruit_plots(telegram_user_id,plot_index)
   select p_telegram_user_id,n from generate_series(0,3) n on conflict do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
    'plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,
    'watered',watered_at is not null,'nextHarvestAt',next_harvest_at,
    'harvestsRemaining',harvests_remaining
  ) order by plot_index),'[]'::jsonb)
   into v_fruit_plots from public.novara_farm_fruit_plots
   where telegram_user_id=p_telegram_user_id;
  return jsonb_build_object(
    'ok',true,'tokenBalance',v_balance,'tokens',v_balance,
    'xp',v_farm.xp,'plots',v_plots,'seeds',v_seeds,
    'inventory',v_inventory,'fruitPlots',v_fruit_plots,'market',v_market,'season',public.novara_farm_get_season(clock_timestamp())
  );
end;
$$;


--
-- Name: novara_farm_get_workshop_state(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_get_workshop_state(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 return jsonb_build_object(
  'ok',true,
  'gathering',jsonb_build_object(
   'tools',coalesce((select jsonb_agg(jsonb_build_object('toolId',tool_id,'durability',durability,'maxDurability',20) order by tool_id)
     from public.novara_farm_tools where telegram_user_id=p_telegram_user_id),'[]'::jsonb),
   'daily',jsonb_build_object(
    'wood',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='wood' and gather_day=v_day),0),
    'stone',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='stone' and gather_day=v_day),0),
    'fiber',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='fiber' and gather_day=v_day),0),
    'limit',5,'resetsAt',(v_day+1)::timestamp at time zone 'UTC'
   )
  )
 );
end;
$$;


--
-- Name: novara_farm_level_from_xp(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_level_from_xp(p_total_xp bigint) RETURNS integer
    LANGUAGE plpgsql IMMUTABLE STRICT
    SET search_path TO ''
    AS $$
declare
  v_level integer := 1;
  v_remaining bigint := greatest(0, p_total_xp);
  v_need bigint;
begin
  while v_level < 100 loop
    v_need := public.novara_farm_xp_required(v_level);
    exit when v_remaining < v_need;
    v_remaining := v_remaining - v_need;
    v_level := v_level + 1;
  end loop;
  return v_level;
end;
$$;


--
-- Name: novara_farm_market_action(bigint, text, uuid, uuid, text, integer, numeric); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_market_action(p_telegram_user_id bigint, p_action text, p_action_id uuid, p_listing_id uuid DEFAULT NULL::uuid, p_item_id text DEFAULT NULL::text, p_quantity integer DEFAULT NULL::integer, p_price_each numeric DEFAULT NULL::numeric) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_listing public.novara_farm_market_listings%rowtype; v_balance numeric; v_total numeric; v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('list','buy','cancel') then return jsonb_build_object('ok',false,'code','invalid_market_action'); end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  if p_action='list' then
    if p_item_id is null or p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed','silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi')
      or p_quantity is null or p_quantity not between 1 and 10000
      or p_price_each is null or p_price_each<=0 or p_price_each>1000000000 then return jsonb_build_object('ok',false,'code','invalid_listing'); end if;
    update public.novara_farm_inventory set quantity=quantity-p_quantity
      where telegram_user_id=p_telegram_user_id and item_id=p_item_id and quantity>=p_quantity;
    if not found then return jsonb_build_object('ok',false,'code','item_unavailable'); end if;
    insert into public.novara_farm_market_listings(seller_user_id,item_id,quantity,price_each)
      values(p_telegram_user_id,p_item_id,p_quantity,p_price_each);
  elsif p_action='cancel' then
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' for update;
    if not found or v_listing.seller_user_id<>p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_found'); end if;
    update public.novara_farm_market_listings set status='cancelled' where id=p_listing_id;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
  else
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' and expires_at>now() for update;
    if not found or v_listing.seller_user_id=p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_available'); end if;
    perform pg_catalog.pg_advisory_xact_lock(hashtextextended(least(p_telegram_user_id,v_listing.seller_user_id)::text||':'||greatest(p_telegram_user_id,v_listing.seller_user_id)::text,0));
    v_total:=v_listing.price_each*v_listing.quantity;
    select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
      into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
    if v_balance<v_total then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
    update public.novara_farm_market_listings set status='sold',buyer_user_id=p_telegram_user_id,sold_at=now() where id=p_listing_id and status='active';
    if not found then return jsonb_build_object('ok',false,'code','listing_already_sold'); end if;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
    insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,reference_id,idempotency_key)
      values(p_telegram_user_id,-v_total,'farm_market_buy',p_listing_id,p_action_id),
            (v_listing.seller_user_id,v_total,'farm_market_sale',p_listing_id,gen_random_uuid());
    insert into public.novara_farm_market_trades(listing_id,buyer_user_id,seller_user_id,item_id,quantity,total_price)
      values(p_listing_id,p_telegram_user_id,v_listing.seller_user_id,v_listing.item_id,v_listing.quantity,v_total);
  end if;
  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('ok',true,'action',p_action);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'market_'||p_action,v_response);
  return v_response;
end;
$$;


--
-- Name: novara_farm_produce_animal_feed(bigint, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_produce_animal_feed(p_telegram_user_id bigint, p_batches integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_level integer; v_wheat integer; v_corn integer; v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_batches is null or p_batches<1 or p_batches>20 then return jsonb_build_object('ok',false,'code','invalid_feed_production'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id) where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then select response into v_response from public.novara_farm_actions where action_id=p_action_id; return v_response||jsonb_build_object('duplicate',true); end if;
 select level into v_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id='feed_mill' for update;
 if coalesce(v_level,0)<1 then return jsonb_build_object('ok',false,'code','feed_mill_required'); end if;
 select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
 select coalesce(quantity,0) into v_corn from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
 if coalesce(v_wheat,0)<2*p_batches or coalesce(v_corn,0)<p_batches then return jsonb_build_object('ok',false,'code','feed_ingredients_required','wheatRequired',2*p_batches,'cornRequired',p_batches); end if;
 update public.novara_farm_inventory set quantity=quantity-2*p_batches where telegram_user_id=p_telegram_user_id and item_id='wheat';
 update public.novara_farm_inventory set quantity=quantity-p_batches where telegram_user_id=p_telegram_user_id and item_id='corn';
 insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,'animal_feed',3*p_batches) on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
 v_response:=jsonb_build_object('ok',true,'batches',p_batches,'feedProduced',3*p_batches,'wheatUsed',2*p_batches,'cornUsed',p_batches);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'animal_feed_produce',v_response); return v_response;
end;$$;


--
-- Name: novara_farm_sell_crop(bigint, text, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_sell_crop(p_telegram_user_id bigint, p_item_id text, p_quantity integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_price numeric(24,8);
  v_total numeric(24,8);
  v_available integer;
  v_pool numeric(24,8);
  v_used numeric(24,8); v_daily_cap numeric(24,8); v_daily_paid numeric(24,8);
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana')
    or p_quantity is null or p_quantity not between 1 and 10000 then
    return jsonb_build_object('ok',false,'code','invalid_farming_sale');
  end if;
  if not exists(
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response||jsonb_build_object('duplicate',true);
  end if;

  v_price:=case p_item_id when 'sunflower' then 0.02 when 'potato' then 0.14 when 'rhubarb' then 0.24 when 'pumpkin' then 0.40 when 'zucchini' then 0.40 when 'carrot' then 0.80 when 'yam' then 0.80 when 'cabbage' then 1.50 when 'broccoli' then 1.50 when 'soybean' then 2.30 when 'beetroot' then 2.80 when 'pepper' then 3.00 when 'cauliflower' then 4.25 when 'parsnip' then 6.50 when 'eggplant' then 8.00 when 'corn' then 9.00 when 'onion' then 10.00 when 'radish' then 9.50 when 'wheat' then 7.00 when 'turnip' then 8.00 when 'kale' then 10.00 when 'artichoke' then 12.00 when 'barley' then 12.00 when 'tomato' then 2.00 when 'lemon' then 3.20 when 'blueberry' then 4.00 when 'orange' then 4.80 when 'apple' then 6.00 when 'banana' then 7.20 else 0 end;
  v_total:=v_price*p_quantity;

  select quantity into v_available from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id=p_item_id for update;
  if not found or v_available<p_quantity then
    return jsonb_build_object('ok',false,'code','insufficient_crop_inventory');
  end if;

  select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
 select max_daily_sale_tokens into v_daily_cap from public.novara_farm_daily_sale_cap_config where id=1 and active=true;
 if not found then return jsonb_build_object('ok',false,'code','daily_sale_cap_not_configured'); end if;
 select coalesce(sum(delta),0) into v_daily_paid from public.novara_farm_token_ledger
 where telegram_user_id=p_telegram_user_id and event_type='farm_shop_sale'
 and created_at >= (date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC');
 if v_daily_paid+v_total>v_daily_cap then return jsonb_build_object('ok',false,'code','daily_sale_limit_reached','dailyLimit',v_daily_cap,'alreadyPaid',v_daily_paid); end if;
  if v_pool is null or v_total>greatest(0,v_pool-v_used) then
    return jsonb_build_object('ok',false,'code','shop_token_pool_unavailable');
  end if;

  update public.novara_farm_inventory set quantity=quantity-p_quantity
    where telegram_user_id=p_telegram_user_id and item_id=p_item_id;
  update public.novara_game_economy set pool_used=pool_used+v_total,updated_at=clock_timestamp() where id=1;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
    values(p_telegram_user_id,v_total,'farm_shop_sale',p_action_id);

  v_response:=public.novara_farm_get_state(p_telegram_user_id)
    ||jsonb_build_object('ok',true,'action','sell_crop','itemId',p_item_id,'quantity',p_quantity,'unitPrice',v_price,'tokensEarned',v_total);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'sell_crop',v_response);
  return v_response;
end;
$$;


--
-- Name: novara_farm_upgrade_barn(bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_upgrade_barn(p_telegram_user_id bigint, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_level integer; v_xp_level integer; v_cost numeric; v_required integer; v_balance numeric(24,8); v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then return jsonb_build_object('ok',false,'code','invalid_barn_upgrade'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
 then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(f.xp) into v_xp_level from public.novara_farms f where f.telegram_user_id=p_telegram_user_id for update;
 select level into v_level from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
 if v_level>=5 then return jsonb_build_object('ok',false,'code','barn_max_level'); end if;
 v_required:=case v_level+1 when 2 then 15 when 3 then 25 when 4 then 40 else 60 end;
 v_cost:=case v_level+1 when 2 then 500 when 3 then 1500 when 4 then 3500 else 7000 end;
 if v_xp_level<v_required then return jsonb_build_object('ok',false,'code','barn_xp_required','requiredLevel',v_required); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
 update public.novara_farm_barns set level=level+1,updated_at=clock_timestamp() where telegram_user_id=p_telegram_user_id;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
 values(p_telegram_user_id,-v_cost,'farm_barn_upgrade',p_action_id,null);
 v_response:=jsonb_build_object('ok',true,'barnLevel',v_level+1,'capacity',10+v_level*5,'cost',v_cost);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'barn_upgrade',v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_upgrade_building(bigint, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_upgrade_building(p_telegram_user_id bigint, p_building_id text, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_level integer; v_xp_level integer; v_cost numeric; v_required integer; v_balance numeric(24,8); v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_building_id not in ('feed_mill','vet_clinic','poultry_coop','dairy_shed','wool_loft') then return jsonb_build_object('ok',false,'code','invalid_building_upgrade'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id) where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then select response into v_response from public.novara_farm_actions where action_id=p_action_id; return v_response||jsonb_build_object('duplicate',true); end if;
 select coalesce(level,0) into v_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id=p_building_id for update; v_level:=coalesce(v_level,0);
 if v_level>=3 then return jsonb_build_object('ok',false,'code','building_max_level'); end if;
 v_required:=case v_level+1 when 1 then 12 when 2 then 25 else 40 end; v_cost:=case v_level+1 when 1 then 400 when 2 then 1200 else 3000 end;
 select public.novara_farm_level_from_xp(xp) into v_xp_level from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
 if coalesce(v_xp_level,1)<v_required then return jsonb_build_object('ok',false,'code','building_xp_required','requiredLevel',v_required); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens','required',v_cost); end if;
 insert into public.novara_farm_buildings(telegram_user_id,building_id,level) values(p_telegram_user_id,p_building_id,1) on conflict(telegram_user_id,building_id) do update set level=public.novara_farm_buildings.level+1,updated_at=clock_timestamp();
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id) values(p_telegram_user_id,-v_cost,'farm_building_upgrade',p_action_id,null);
 v_response:=jsonb_build_object('ok',true,'buildingId',p_building_id,'level',v_level+1,'cost',v_cost,'requiredXpLevel',v_required);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'building_upgrade',v_response); return v_response;
end;$$;


--
-- Name: novara_farm_upgrade_land(bigint, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_upgrade_land(p_telegram_user_id bigint, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_farm public.novara_farms%rowtype; v_next integer; v_xp_level integer; v_daily numeric(24,8); v_version text; v_cost numeric(24,8); v_balance numeric(24,8); v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then return jsonb_build_object('ok',false,'code','invalid_upgrade_request'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id) where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then select response into v_response from public.novara_farm_actions where action_id=p_action_id; return v_response||jsonb_build_object('duplicate',true); end if;
 select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
 if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
 if v_farm.land_level>=100 then return jsonb_build_object('ok',false,'code','max_land_level'); end if;
 v_next:=v_farm.land_level+1; v_xp_level:=public.novara_farm_level_from_xp(v_farm.xp);
 if v_xp_level<v_next then return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_next,'currentXpLevel',v_xp_level); end if;
 select c.max_daily_net_earnings,c.config_version into v_daily,v_version from public.novara_farm_land_economy_config c join public.novara_farm_daily_reward_schedules s on s.version=c.reward_schedule_version and s.active=true and s.valid_from<=clock_timestamp() and (s.valid_until is null or s.valid_until>clock_timestamp()) where c.destination_land_level=v_next and c.active=true;
 if v_daily is null or v_daily<=0 or v_version is null then return jsonb_build_object('ok',false,'code','land_economy_not_configured'); end if;
 v_cost:=ceil(45*v_daily);
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens','requiredTokens',v_cost,'tokenBalance',v_balance); end if;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,reference_id,idempotency_key) values(p_telegram_user_id,-v_cost,'farm_land_upgrade',p_action_id,p_action_id);
 update public.novara_farms set land_level=v_next,updated_at=clock_timestamp() where telegram_user_id=p_telegram_user_id;
 v_response:=public.novara_farm_get_state(p_telegram_user_id)||public.novara_farm_get_progression(p_telegram_user_id)||jsonb_build_object('ok',true,'action','land_upgrade');
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'land_upgrade',v_response);
 return v_response;
end; $$;


--
-- Name: novara_farm_wallet_adjustment(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_wallet_adjustment(p_telegram_user_id bigint) RETURNS numeric
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(sum(delta),0)::numeric
  from public.novara_farm_token_ledger
  where telegram_user_id=p_telegram_user_id;
$$;


--
-- Name: novara_farm_workshop_action(bigint, text, text, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_workshop_action(p_telegram_user_id bigint, p_action text, p_item_id text, p_quantity integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_day date := (clock_timestamp() at time zone 'UTC')::date;
 v_tool text; v_cost numeric(24,8); v_balance numeric(24,8);
 v_count integer; v_yield integer; v_level integer; v_durability integer;
 v_wood integer:=0; v_stone integer:=0; v_fiber integer:=0; v_plank integer:=0; v_rope integer:=0;
 v_xp integer:=1; v_response jsonb; v_now timestamptz:=clock_timestamp();
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy_tool','repair','gather','craft') then
  return jsonb_build_object('ok',false,'code','invalid_workshop_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 if p_action='craft' and (p_quantity is null or p_quantity not between 1 and 10) then
  return jsonb_build_object('ok',false,'code','invalid_craft_quantity');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(xp) into v_level
  from public.novara_farms where telegram_user_id=p_telegram_user_id for update;

 if p_action='buy_tool' then
  if p_item_id not in ('axe','pickaxe','sickle') then return jsonb_build_object('ok',false,'code','invalid_tool'); end if;
  if (p_item_id='pickaxe' and v_level<2) or (p_item_id='sickle' and v_level<3) then
   return jsonb_build_object('ok',false,'code','tool_level_required','requiredLevel',case p_item_id when 'pickaxe' then 2 else 3 end);
  end if;
  if exists(select 1 from public.novara_farm_tools where telegram_user_id=p_telegram_user_id and tool_id=p_item_id) then
   return jsonb_build_object('ok',false,'code','tool_already_owned');
  end if;
  v_cost:=case p_item_id when 'axe' then 10 when 'pickaxe' then 12 when 'sickle' then 8 end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  insert into public.novara_farm_tools(telegram_user_id,tool_id,durability) values(p_telegram_user_id,p_item_id,20);
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_tool_purchase',p_action_id);

 elsif p_action='repair' then
  if p_item_id not in ('axe','pickaxe','sickle') then return jsonb_build_object('ok',false,'code','invalid_tool'); end if;
  select durability into v_durability from public.novara_farm_tools
   where telegram_user_id=p_telegram_user_id and tool_id=p_item_id for update;
  if not found then return jsonb_build_object('ok',false,'code','tool_not_owned'); end if;
  if v_durability>=20 then return jsonb_build_object('ok',false,'code','tool_already_full'); end if;
  v_cost:=2;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  update public.novara_farm_tools set durability=least(20,durability+5),updated_at=v_now
   where telegram_user_id=p_telegram_user_id and tool_id=p_item_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_tool_repair',p_action_id);

 elsif p_action='gather' then
  if p_item_id not in ('wood','stone','fiber') then return jsonb_build_object('ok',false,'code','invalid_resource'); end if;
  v_tool:=case p_item_id when 'wood' then 'axe' when 'stone' then 'pickaxe' else 'sickle' end;
  if (v_tool='pickaxe' and v_level<2) or (v_tool='sickle' and v_level<3) then
   return jsonb_build_object('ok',false,'code','gathering_level_required','requiredLevel',case v_tool when 'pickaxe' then 2 else 3 end);
  end if;
  select durability into v_durability from public.novara_farm_tools
   where telegram_user_id=p_telegram_user_id and tool_id=v_tool for update;
  if not found then return jsonb_build_object('ok',false,'code','tool_required','toolId',v_tool); end if;
  if v_durability<=0 then return jsonb_build_object('ok',false,'code','tool_needs_repair','toolId',v_tool); end if;
  insert into public.novara_farm_gathering_daily(telegram_user_id,resource_id,gather_day,gather_count)
   values(p_telegram_user_id,p_item_id,v_day,0) on conflict do nothing;
  select gather_count into v_count from public.novara_farm_gathering_daily
   where telegram_user_id=p_telegram_user_id and resource_id=p_item_id and gather_day=v_day for update;
  if v_count>=5 then return jsonb_build_object('ok',false,'code','daily_gather_limit'); end if;
  v_yield:=case p_item_id when 'fiber' then 1+floor(random()*3)::integer else 1+floor(random()*2)::integer end;
  update public.novara_farm_gathering_daily set gather_count=gather_count+1
   where telegram_user_id=p_telegram_user_id and resource_id=p_item_id and gather_day=v_day;
  update public.novara_farm_tools set durability=durability-1,updated_at=v_now
   where telegram_user_id=p_telegram_user_id and tool_id=v_tool;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
   values(p_telegram_user_id,p_item_id,v_yield)
   on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  v_xp:=1;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);

 else
  if p_item_id not in ('plank','stone_brick','rope','sturdy_crate') then return jsonb_build_object('ok',false,'code','invalid_recipe'); end if;
  if p_item_id='sturdy_crate' and v_level<10 then return jsonb_build_object('ok',false,'code','recipe_level_required','requiredLevel',10); end if;
  v_wood:=case p_item_id when 'plank' then 3 when 'sturdy_crate' then 0 else 0 end*p_quantity;
  v_stone:=case p_item_id when 'stone_brick' then 3 else 0 end*p_quantity;
  v_fiber:=case p_item_id when 'rope' then 2 else 0 end*p_quantity;
  v_plank:=case p_item_id when 'sturdy_crate' then 4 else 0 end*p_quantity;
  v_rope:=case p_item_id when 'sturdy_crate' then 2 else 0 end*p_quantity;
  -- Validate every ingredient before consuming any of them, so failed recipes cannot partially debit inventory.
  if v_wood>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='wood'),0)<v_wood then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','wood','required',v_wood);
  end if;
  if v_stone>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='stone'),0)<v_stone then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','stone','required',v_stone);
  end if;
  if v_fiber>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fiber'),0)<v_fiber then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','fiber','required',v_fiber);
  end if;
  if v_plank>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='plank'),0)<v_plank then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','plank','required',v_plank);
  end if;
  if v_rope>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='rope'),0)<v_rope then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','rope','required',v_rope);
  end if;
  if v_wood>0 then update public.novara_farm_inventory set quantity=quantity-v_wood where telegram_user_id=p_telegram_user_id and item_id='wood'; end if;
  if v_stone>0 then update public.novara_farm_inventory set quantity=quantity-v_stone where telegram_user_id=p_telegram_user_id and item_id='stone'; end if;
  if v_fiber>0 then update public.novara_farm_inventory set quantity=quantity-v_fiber where telegram_user_id=p_telegram_user_id and item_id='fiber'; end if;
  if v_plank>0 then update public.novara_farm_inventory set quantity=quantity-v_plank where telegram_user_id=p_telegram_user_id and item_id='plank'; end if;
  if v_rope>0 then update public.novara_farm_inventory set quantity=quantity-v_rope where telegram_user_id=p_telegram_user_id and item_id='rope'; end if;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
   values(p_telegram_user_id,p_item_id,p_quantity)
   on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  v_xp:=case p_item_id when 'sturdy_crate' then 2 else 1 end;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);
 end if;

 v_response:=jsonb_build_object('ok',true,'action',p_action,'itemId',p_item_id,
  'xpAwarded',case when p_action in ('gather','craft') then v_xp else 0 end,
  'gathering',(public.novara_farm_get_workshop_state(p_telegram_user_id)->'gathering'));
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  values(p_action_id,p_telegram_user_id,'workshop_'||p_action,v_response);
 return v_response;
end;
$$;


--
-- Name: novara_farm_xp_required(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_farm_xp_required(p_current_level integer) RETURNS bigint
    LANGUAGE sql IMMUTABLE STRICT
    SET search_path TO ''
    AS $$
  select case
    when p_current_level between 1 and 99
      then ceil(1192.5 + 13 * p_current_level)::bigint
    else null
  end;
$$;


--
-- Name: novara_get_player_stats(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_get_player_stats(p_telegram_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: novara_get_public_tokenomics(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_get_public_tokenomics() RETURNS jsonb
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: novara_ludo_wallet_adjustment(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_ludo_wallet_adjustment(p_telegram_user_id bigint) RETURNS numeric
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(sum(delta), 0)::numeric(24,8)
  from public.novara_ludo_wallet_ledger
  where telegram_user_id = p_telegram_user_id;
$$;


--
-- Name: novara_save_player_profile(bigint, text, smallint, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_save_player_profile(p_telegram_user_id bigint, p_player_name text, p_age_years smallint, p_adult_attested boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: novara_solve_challenge(bigint, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.novara_solve_challenge(p_telegram_user_id bigint, p_challenge_id uuid, p_choice text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: novara_ai_findings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_ai_findings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    agent_id text NOT NULL,
    finding_code text NOT NULL,
    severity text NOT NULL,
    title text NOT NULL,
    evidence jsonb DEFAULT '{}'::jsonb NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reviewed_at timestamp with time zone,
    CONSTRAINT novara_ai_findings_agent_id_check CHECK (((length(agent_id) >= 1) AND (length(agent_id) <= 80))),
    CONSTRAINT novara_ai_findings_evidence_check CHECK (((jsonb_typeof(evidence) = 'object'::text) AND (pg_column_size(evidence) <= 16384))),
    CONSTRAINT novara_ai_findings_finding_code_check CHECK (((length(finding_code) >= 1) AND (length(finding_code) <= 100))),
    CONSTRAINT novara_ai_findings_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'low'::text, 'medium'::text, 'high'::text, 'critical'::text]))),
    CONSTRAINT novara_ai_findings_status_check CHECK ((status = ANY (ARRAY['open'::text, 'accepted'::text, 'rejected'::text, 'fixed'::text]))),
    CONSTRAINT novara_ai_findings_title_check CHECK (((length(title) >= 1) AND (length(title) <= 240)))
);


--
-- Name: novara_championship_completions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_championship_completions (
    completion_order bigint NOT NULL,
    telegram_user_id bigint NOT NULL,
    xp_at_completion bigint NOT NULL,
    completed_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    verification_status text DEFAULT 'pending_manual_review'::text NOT NULL,
    CONSTRAINT novara_championship_completions_verification_status_check CHECK ((verification_status = ANY (ARRAY['pending_manual_review'::text, 'verified'::text, 'disqualified'::text]))),
    CONSTRAINT novara_championship_completions_xp_at_completion_check CHECK ((xp_at_completion >= 0))
);


--
-- Name: novara_championship_completions_completion_order_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.novara_championship_completions ALTER COLUMN completion_order ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.novara_championship_completions_completion_order_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: novara_championship_ip_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_championship_ip_claims (
    telegram_user_id bigint NOT NULL,
    ip_digest text NOT NULL,
    claimed_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT novara_championship_ip_claims_ip_digest_check CHECK ((ip_digest ~ '^[a-f0-9]{64}$'::text))
);


--
-- Name: novara_farm_action_rate_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_action_rate_limits (
    telegram_user_id bigint NOT NULL,
    action_day date NOT NULL,
    action_count integer DEFAULT 0 NOT NULL,
    last_action_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_action_rate_limits_action_count_check CHECK (((action_count >= 0) AND (action_count <= 10000)))
);


--
-- Name: novara_farm_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_actions (
    action_id uuid NOT NULL,
    telegram_user_id bigint NOT NULL,
    action_type text NOT NULL,
    response jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: novara_farm_animals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_animals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    telegram_user_id bigint NOT NULL,
    animal_type text NOT NULL,
    last_fed_at timestamp with time zone,
    product_ready_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sex text DEFAULT 'female'::text NOT NULL,
    mature_at timestamp with time zone DEFAULT now() NOT NULL,
    mother_id uuid,
    father_id uuid,
    breeding_ready_at timestamp with time zone,
    disease_code text,
    disease_started_at timestamp with time zone,
    last_treated_at timestamp with time zone,
    last_health_check_on date DEFAULT CURRENT_DATE NOT NULL,
    CONSTRAINT novara_farm_animals_animal_type_check CHECK ((animal_type = ANY (ARRAY['chicken'::text, 'cow'::text, 'sheep'::text]))),
    CONSTRAINT novara_farm_animals_disease_code_check CHECK (((disease_code IS NULL) OR (disease_code = 'seasonal_fever'::text))),
    CONSTRAINT novara_farm_animals_feed_cycle_check CHECK ((((last_fed_at IS NULL) AND (product_ready_at IS NULL)) OR ((last_fed_at IS NOT NULL) AND (product_ready_at IS NOT NULL) AND (product_ready_at > last_fed_at)))),
    CONSTRAINT novara_farm_animals_sex_check CHECK ((sex = ANY (ARRAY['female'::text, 'male'::text])))
);


--
-- Name: novara_farm_barns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_barns (
    telegram_user_id bigint NOT NULL,
    level integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_barns_level_check CHECK (((level >= 1) AND (level <= 5)))
);


--
-- Name: novara_farm_buildings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_buildings (
    telegram_user_id bigint NOT NULL,
    building_id text NOT NULL,
    level integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_buildings_building_id_check CHECK ((building_id = ANY (ARRAY['feed_mill'::text, 'vet_clinic'::text, 'poultry_coop'::text, 'dairy_shed'::text, 'wool_loft'::text]))),
    CONSTRAINT novara_farm_buildings_level_check CHECK (((level >= 1) AND (level <= 3)))
);


--
-- Name: novara_farm_cook_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_cook_actions (
    action_id uuid NOT NULL,
    telegram_user_id bigint NOT NULL,
    response jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: novara_farm_daily_chore_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_daily_chore_claims (
    telegram_user_id bigint NOT NULL,
    task_day date NOT NULL,
    chore_id text NOT NULL,
    action_id uuid NOT NULL,
    xp_awarded smallint NOT NULL,
    claimed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_daily_chore_claims_chore_id_check CHECK ((chore_id = ANY (ARRAY['plant'::text, 'water'::text, 'harvest'::text]))),
    CONSTRAINT novara_farm_daily_chore_claims_xp_awarded_check CHECK (((xp_awarded >= 1) AND (xp_awarded <= 2)))
);


--
-- Name: novara_farm_daily_deliveries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_daily_deliveries (
    telegram_user_id bigint NOT NULL,
    task_day date NOT NULL,
    order_no smallint NOT NULL,
    item_id text NOT NULL,
    quantity integer NOT NULL,
    xp_reward smallint NOT NULL,
    completed_at timestamp with time zone,
    CONSTRAINT novara_farm_daily_deliveries_item_id_check CHECK ((item_id = ANY (ARRAY['sunflower'::text, 'potato'::text, 'rhubarb'::text, 'pumpkin'::text, 'zucchini'::text, 'carrot'::text, 'yam'::text, 'cabbage'::text, 'broccoli'::text, 'soybean'::text, 'beetroot'::text, 'pepper'::text, 'cauliflower'::text, 'parsnip'::text, 'eggplant'::text, 'corn'::text, 'onion'::text, 'radish'::text, 'wheat'::text, 'turnip'::text, 'kale'::text, 'artichoke'::text, 'barley'::text]))),
    CONSTRAINT novara_farm_daily_deliveries_order_no_check CHECK (((order_no >= 1) AND (order_no <= 6))),
    CONSTRAINT novara_farm_daily_deliveries_quantity_check CHECK (((quantity >= 1) AND (quantity <= 2))),
    CONSTRAINT novara_farm_daily_deliveries_xp_reward_check CHECK (((xp_reward >= 1) AND (xp_reward <= 2)))
);


--
-- Name: novara_farm_daily_reward_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_daily_reward_schedules (
    version text NOT NULL,
    active boolean DEFAULT false NOT NULL,
    valid_from timestamp with time zone NOT NULL,
    valid_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    reward_level_1_10 numeric(24,8) DEFAULT 0.11 NOT NULL,
    reward_level_11_25 numeric(24,8) DEFAULT 0.15 NOT NULL,
    reward_level_26_50 numeric(24,8) DEFAULT 0.19 NOT NULL,
    reward_level_51_75 numeric(24,8) DEFAULT 0.23 NOT NULL,
    reward_level_76_100 numeric(24,8) DEFAULT 0.27 NOT NULL,
    economy_verified boolean DEFAULT false NOT NULL,
    economy_audit_version text,
    CONSTRAINT novara_farm_daily_reward_schedules_amounts_check CHECK (((reward_level_1_10 > (0)::numeric) AND (reward_level_11_25 > (0)::numeric) AND (reward_level_26_50 > (0)::numeric) AND (reward_level_51_75 > (0)::numeric) AND (reward_level_76_100 > (0)::numeric))),
    CONSTRAINT novara_farm_daily_reward_schedules_check CHECK (((valid_until IS NULL) OR (valid_until > valid_from))),
    CONSTRAINT novara_farm_daily_reward_schedules_version_check CHECK (((length(version) >= 1) AND (length(version) <= 64))),
    CONSTRAINT novara_farm_reward_schedule_economy_verified CHECK (((NOT active) OR ((economy_verified = true) AND (economy_audit_version IS NOT NULL) AND ((length(economy_audit_version) >= 1) AND (length(economy_audit_version) <= 64)))))
);


--
-- Name: TABLE novara_farm_daily_reward_schedules; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.novara_farm_daily_reward_schedules IS 'Server-only version registry for an implemented and enforced daily NOVARA reward schedule. Keep empty until reward issuance RPCs, caps and idempotency are deployed and tested.';


--
-- Name: COLUMN novara_farm_daily_reward_schedules.economy_verified; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.novara_farm_daily_reward_schedules.economy_verified IS 'Must be true before a schedule can be activated. Requires verified per-level task availability, input costs and non-negative maximum daily net earnings.';


--
-- Name: COLUMN novara_farm_daily_reward_schedules.economy_audit_version; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.novara_farm_daily_reward_schedules.economy_audit_version IS 'Immutable audit identifier for the verified daily task net-earnings calculation used by land upgrade pricing.';


--
-- Name: novara_farm_daily_sale_cap_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_daily_sale_cap_config (
    id smallint NOT NULL,
    max_daily_sale_tokens numeric(24,8) NOT NULL,
    active boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT novara_farm_daily_sale_cap_config_id_check CHECK ((id = 1)),
    CONSTRAINT novara_farm_daily_sale_cap_config_max_daily_sale_tokens_check CHECK ((max_daily_sale_tokens > (0)::numeric))
);


--
-- Name: novara_farm_daily_token_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_daily_token_claims (
    telegram_user_id bigint NOT NULL,
    reward_day date NOT NULL,
    schedule_version text NOT NULL,
    level_at_claim smallint NOT NULL,
    reward_amount numeric(24,8) NOT NULL,
    action_id uuid NOT NULL,
    claimed_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT novara_farm_daily_token_claims_level_at_claim_check CHECK (((level_at_claim >= 1) AND (level_at_claim <= 100))),
    CONSTRAINT novara_farm_daily_token_claims_reward_amount_check CHECK ((reward_amount > (0)::numeric))
);


--
-- Name: novara_farm_fishing_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_fishing_actions (
    action_id uuid NOT NULL,
    telegram_user_id bigint NOT NULL,
    response jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: novara_farm_fishing_casts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_fishing_casts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    telegram_user_id bigint NOT NULL,
    habitat text NOT NULL,
    fish_id text,
    bite_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_fishing_casts_check CHECK ((expires_at > bite_at)),
    CONSTRAINT novara_farm_fishing_casts_fish_id_check CHECK (((fish_id IS NULL) OR (fish_id = ANY (ARRAY['silver_minnow'::text, 'sunscale_perch'::text, 'reed_carp'::text, 'blueglass_trout'::text, 'moonfin_koi'::text])))),
    CONSTRAINT novara_farm_fishing_casts_habitat_check CHECK ((habitat = ANY (ARRAY['pond'::text, 'river'::text, 'woodland-water'::text]))),
    CONSTRAINT novara_farm_fishing_casts_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'caught'::text, 'missed'::text])))
);


--
-- Name: novara_farm_fishing_gear; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_fishing_gear (
    telegram_user_id bigint NOT NULL,
    rod_durability smallint DEFAULT 30 NOT NULL,
    purchased_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_fishing_gear_rod_durability_check CHECK (((rod_durability >= 0) AND (rod_durability <= 30)))
);


--
-- Name: novara_farm_fruit_plots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_fruit_plots (
    telegram_user_id bigint NOT NULL,
    plot_index smallint NOT NULL,
    crop_id text,
    planted_at timestamp with time zone,
    watered_at timestamp with time zone,
    next_harvest_at timestamp with time zone,
    harvests_remaining smallint DEFAULT 0 NOT NULL,
    CONSTRAINT novara_farm_fruit_plots_check CHECK ((((crop_id IS NULL) AND (planted_at IS NULL) AND (watered_at IS NULL) AND (next_harvest_at IS NULL) AND (harvests_remaining = 0)) OR ((crop_id IS NOT NULL) AND (planted_at IS NOT NULL) AND (next_harvest_at IS NOT NULL) AND ((harvests_remaining >= 1) AND (harvests_remaining <= 5))))),
    CONSTRAINT novara_farm_fruit_plots_crop_id_check CHECK ((crop_id = ANY (ARRAY['tomato'::text, 'lemon'::text, 'blueberry'::text, 'orange'::text, 'apple'::text, 'banana'::text]))),
    CONSTRAINT novara_farm_fruit_plots_harvests_remaining_check CHECK (((harvests_remaining >= 0) AND (harvests_remaining <= 5))),
    CONSTRAINT novara_farm_fruit_plots_plot_index_check CHECK (((plot_index >= 0) AND (plot_index <= 3)))
);


--
-- Name: novara_farm_fruit_timing_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_fruit_timing_config (
    crop_id text NOT NULL,
    first_harvest_seconds integer NOT NULL,
    regrowth_seconds integer NOT NULL,
    active boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT novara_farm_fruit_timing_config_crop_id_check CHECK ((crop_id = ANY (ARRAY['tomato'::text, 'lemon'::text, 'blueberry'::text, 'orange'::text, 'apple'::text, 'banana'::text]))),
    CONSTRAINT novara_farm_fruit_timing_config_first_harvest_seconds_check CHECK (((first_harvest_seconds >= 3600) AND (first_harvest_seconds <= 2592000))),
    CONSTRAINT novara_farm_fruit_timing_config_regrowth_seconds_check CHECK (((regrowth_seconds >= 3600) AND (regrowth_seconds <= 2592000)))
);


--
-- Name: novara_farm_gathering_daily; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_gathering_daily (
    telegram_user_id bigint NOT NULL,
    resource_id text NOT NULL,
    gather_day date NOT NULL,
    gather_count smallint DEFAULT 0 NOT NULL,
    CONSTRAINT novara_farm_gathering_daily_gather_count_check CHECK (((gather_count >= 0) AND (gather_count <= 5))),
    CONSTRAINT novara_farm_gathering_daily_resource_id_check CHECK ((resource_id = ANY (ARRAY['wood'::text, 'stone'::text, 'fiber'::text])))
);


--
-- Name: novara_farm_inventory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_inventory (
    telegram_user_id bigint NOT NULL,
    item_id text NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    CONSTRAINT novara_farm_inventory_item_id_check CHECK ((item_id = ANY (ARRAY['sunflower'::text, 'potato'::text, 'rhubarb'::text, 'pumpkin'::text, 'zucchini'::text, 'carrot'::text, 'yam'::text, 'cabbage'::text, 'broccoli'::text, 'soybean'::text, 'beetroot'::text, 'pepper'::text, 'cauliflower'::text, 'parsnip'::text, 'eggplant'::text, 'corn'::text, 'onion'::text, 'radish'::text, 'wheat'::text, 'turnip'::text, 'kale'::text, 'artichoke'::text, 'barley'::text, 'tomato'::text, 'lemon'::text, 'blueberry'::text, 'orange'::text, 'apple'::text, 'banana'::text, 'wood'::text, 'stone'::text, 'fiber'::text, 'plank'::text, 'stone_brick'::text, 'rope'::text, 'sturdy_crate'::text, 'egg'::text, 'milk'::text, 'wool'::text, 'animal_feed'::text, 'vegetable_stew'::text, 'fruit_salad'::text, 'farmhouse_omelette'::text, 'fishing_bait'::text, 'silver_minnow'::text, 'sunscale_perch'::text, 'reed_carp'::text, 'blueglass_trout'::text, 'moonfin_koi'::text]))),
    CONSTRAINT novara_farm_inventory_quantity_check CHECK ((quantity >= 0))
);


--
-- Name: novara_farm_land_economy_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_land_economy_config (
    destination_land_level integer NOT NULL,
    max_daily_net_earnings numeric(24,8) NOT NULL,
    config_version text NOT NULL,
    active boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    reward_schedule_version text,
    CONSTRAINT novara_farm_land_config_active_schedule_required CHECK (((NOT active) OR (reward_schedule_version IS NOT NULL))),
    CONSTRAINT novara_farm_land_economy_config_config_version_check CHECK (((length(config_version) >= 1) AND (length(config_version) <= 64))),
    CONSTRAINT novara_farm_land_economy_config_destination_land_level_check CHECK (((destination_land_level >= 2) AND (destination_land_level <= 100))),
    CONSTRAINT novara_farm_land_economy_config_max_daily_net_earnings_check CHECK ((max_daily_net_earnings > (0)::numeric))
);


--
-- Name: novara_farm_market_listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_market_listings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seller_user_id bigint NOT NULL,
    item_id text NOT NULL,
    quantity integer NOT NULL,
    price_each numeric(24,8) NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '7 days'::interval) NOT NULL,
    buyer_user_id bigint,
    sold_at timestamp with time zone,
    CONSTRAINT novara_farm_market_listings_item_id_check CHECK ((item_id = ANY (ARRAY['sunflower'::text, 'potato'::text, 'rhubarb'::text, 'pumpkin'::text, 'zucchini'::text, 'carrot'::text, 'yam'::text, 'cabbage'::text, 'broccoli'::text, 'soybean'::text, 'beetroot'::text, 'pepper'::text, 'cauliflower'::text, 'parsnip'::text, 'eggplant'::text, 'corn'::text, 'onion'::text, 'radish'::text, 'wheat'::text, 'turnip'::text, 'kale'::text, 'artichoke'::text, 'barley'::text, 'tomato'::text, 'lemon'::text, 'blueberry'::text, 'orange'::text, 'apple'::text, 'banana'::text, 'wood'::text, 'stone'::text, 'fiber'::text, 'plank'::text, 'stone_brick'::text, 'rope'::text, 'sturdy_crate'::text, 'egg'::text, 'milk'::text, 'wool'::text, 'animal_feed'::text, 'silver_minnow'::text, 'sunscale_perch'::text, 'reed_carp'::text, 'blueglass_trout'::text, 'moonfin_koi'::text]))),
    CONSTRAINT novara_farm_market_listings_price_each_check CHECK (((price_each > (0)::numeric) AND (price_each <= (1000000000)::numeric))),
    CONSTRAINT novara_farm_market_listings_quantity_check CHECK (((quantity >= 1) AND (quantity <= 10000))),
    CONSTRAINT novara_farm_market_listings_status_check CHECK ((status = ANY (ARRAY['active'::text, 'sold'::text, 'cancelled'::text, 'expired'::text])))
);


--
-- Name: novara_farm_market_trades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_market_trades (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    listing_id uuid NOT NULL,
    buyer_user_id bigint NOT NULL,
    seller_user_id bigint NOT NULL,
    item_id text NOT NULL,
    quantity integer NOT NULL,
    total_price numeric(24,8) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_market_trades_total_price_check CHECK ((total_price > (0)::numeric))
);


--
-- Name: novara_farm_plots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_plots (
    telegram_user_id bigint NOT NULL,
    plot_index smallint NOT NULL,
    crop_id text,
    planted_at timestamp with time zone,
    watered_at timestamp with time zone,
    CONSTRAINT novara_farm_plots_check CHECK ((((crop_id IS NULL) AND (planted_at IS NULL) AND (watered_at IS NULL)) OR ((crop_id IS NOT NULL) AND (planted_at IS NOT NULL)))),
    CONSTRAINT novara_farm_plots_crop_id_check CHECK (((crop_id IS NULL) OR (crop_id = ANY (ARRAY['sunflower'::text, 'potato'::text, 'rhubarb'::text, 'pumpkin'::text, 'zucchini'::text, 'carrot'::text, 'yam'::text, 'cabbage'::text, 'broccoli'::text, 'soybean'::text, 'beetroot'::text, 'pepper'::text, 'cauliflower'::text, 'parsnip'::text, 'eggplant'::text, 'corn'::text, 'onion'::text, 'radish'::text, 'wheat'::text, 'turnip'::text, 'kale'::text, 'artichoke'::text, 'barley'::text])))),
    CONSTRAINT novara_farm_plots_plot_index_check CHECK (((plot_index >= 0) AND (plot_index <= 15)))
);


--
-- Name: novara_farm_seeds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_seeds (
    telegram_user_id bigint NOT NULL,
    item_id text NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    CONSTRAINT novara_farm_seeds_item_id_check CHECK ((item_id = ANY (ARRAY['sunflower'::text, 'potato'::text, 'rhubarb'::text, 'pumpkin'::text, 'zucchini'::text, 'carrot'::text, 'yam'::text, 'cabbage'::text, 'broccoli'::text, 'soybean'::text, 'beetroot'::text, 'pepper'::text, 'cauliflower'::text, 'parsnip'::text, 'eggplant'::text, 'corn'::text, 'onion'::text, 'radish'::text, 'wheat'::text, 'turnip'::text, 'kale'::text, 'artichoke'::text, 'barley'::text, 'tomato'::text, 'lemon'::text, 'blueberry'::text, 'orange'::text, 'apple'::text, 'banana'::text]))),
    CONSTRAINT novara_farm_seeds_quantity_check CHECK ((quantity >= 0))
);


--
-- Name: novara_farm_token_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_token_ledger (
    id bigint NOT NULL,
    telegram_user_id bigint NOT NULL,
    delta numeric(24,8) NOT NULL,
    event_type text NOT NULL,
    reference_id uuid,
    idempotency_key uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_token_ledger_delta_check CHECK ((delta <> (0)::numeric)),
    CONSTRAINT novara_farm_token_ledger_event_type_check CHECK ((event_type = ANY (ARRAY['farm_harvest'::text, 'farm_seed_purchase'::text, 'farm_market_buy'::text, 'farm_market_sale'::text, 'farm_shop_sale'::text, 'farm_land_upgrade'::text, 'farm_tool_purchase'::text, 'farm_tool_repair'::text, 'farm_animal_purchase'::text, 'farm_animal_breeding'::text, 'farm_barn_upgrade'::text, 'farm_vet_treatment'::text, 'farm_building_upgrade'::text, 'farm_fishing_purchase'::text, 'farm_daily_task_reward'::text])))
);


--
-- Name: novara_farm_token_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_token_ledger ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.novara_farm_token_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: novara_farm_tools; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_tools (
    telegram_user_id bigint NOT NULL,
    tool_id text NOT NULL,
    durability smallint DEFAULT 20 NOT NULL,
    purchased_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_tools_durability_check CHECK (((durability >= 0) AND (durability <= 20))),
    CONSTRAINT novara_farm_tools_tool_id_check CHECK ((tool_id = ANY (ARRAY['axe'::text, 'pickaxe'::text, 'sickle'::text])))
);


--
-- Name: novara_farm_xp_daily; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farm_xp_daily (
    telegram_user_id bigint NOT NULL,
    xp_day date NOT NULL,
    xp_awarded smallint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_farm_xp_daily_xp_awarded_check CHECK (((xp_awarded >= 0) AND (xp_awarded <= 25)))
);


--
-- Name: novara_farms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_farms (
    telegram_user_id bigint NOT NULL,
    xp bigint DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    land_level integer DEFAULT 1 NOT NULL,
    CONSTRAINT novara_farms_land_level_check CHECK (((land_level >= 1) AND (land_level <= 100))),
    CONSTRAINT novara_farms_xp_check CHECK ((xp >= 0))
);


--
-- Name: novara_game_challenges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_game_challenges (
    challenge_id uuid DEFAULT gen_random_uuid() NOT NULL,
    telegram_user_id bigint NOT NULL,
    target_choice text NOT NULL,
    options text[] NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    solved_at timestamp with time zone,
    CONSTRAINT novara_game_challenges_attempts_check CHECK (((attempts >= 0) AND (attempts <= 3))),
    CONSTRAINT novara_game_challenges_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'solved'::text, 'expired'::text])))
);


--
-- Name: novara_game_economy; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_game_economy (
    id smallint NOT NULL,
    total_supply numeric(24,8) NOT NULL,
    game_pool numeric(24,8) NOT NULL,
    pool_used numeric(24,8) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    referral_payouts_enabled boolean DEFAULT false NOT NULL,
    CONSTRAINT novara_game_economy_check CHECK (((pool_used >= (0)::numeric) AND (pool_used <= game_pool))),
    CONSTRAINT novara_game_economy_check1 CHECK ((game_pool <= total_supply)),
    CONSTRAINT novara_game_economy_game_pool_check CHECK ((game_pool = ('3000000000'::bigint)::numeric)),
    CONSTRAINT novara_game_economy_id_check CHECK ((id = 1)),
    CONSTRAINT novara_game_economy_total_supply_check CHECK ((total_supply = ('10000000000'::bigint)::numeric))
);


--
-- Name: novara_ludo_matches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_ludo_matches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    stake_amount numeric(24,8) NOT NULL,
    player_one_id bigint NOT NULL,
    player_two_id bigint,
    status text DEFAULT 'waiting'::text NOT NULL,
    board_state jsonb DEFAULT '{}'::jsonb NOT NULL,
    current_turn_user_id bigint,
    winner_user_id bigint,
    prize_amount numeric(24,8) DEFAULT 0 NOT NULL,
    pool_cut numeric(24,8) DEFAULT 0 NOT NULL,
    cancel_reason text,
    last_action_id uuid,
    expires_at timestamp with time zone DEFAULT (now() + '00:05:00'::interval),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_ludo_matches_pool_cut_check CHECK ((pool_cut >= (0)::numeric)),
    CONSTRAINT novara_ludo_matches_prize_amount_check CHECK ((prize_amount >= (0)::numeric)),
    CONSTRAINT novara_ludo_matches_stake_amount_check CHECK ((stake_amount = ANY (ARRAY[(1)::numeric, (3)::numeric, (5)::numeric]))),
    CONSTRAINT novara_ludo_matches_status_check CHECK ((status = ANY (ARRAY['waiting'::text, 'active'::text, 'completed'::text, 'cancelled'::text]))),
    CONSTRAINT novara_ludo_two_different_players CHECK (((player_two_id IS NULL) OR (player_two_id <> player_one_id))),
    CONSTRAINT novara_ludo_winner_is_player CHECK (((winner_user_id IS NULL) OR ((winner_user_id = player_one_id) OR (winner_user_id = player_two_id))))
);


--
-- Name: novara_ludo_wallet_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_ludo_wallet_ledger (
    id bigint NOT NULL,
    match_id uuid NOT NULL,
    telegram_user_id bigint NOT NULL,
    event_type text NOT NULL,
    delta numeric(24,8) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_ludo_wallet_ledger_delta_check CHECK ((delta <> (0)::numeric)),
    CONSTRAINT novara_ludo_wallet_ledger_event_type_check CHECK ((event_type = ANY (ARRAY['entry_fee'::text, 'winner_prize'::text, 'refund'::text])))
);


--
-- Name: novara_ludo_wallet_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.novara_ludo_wallet_ledger ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.novara_ludo_wallet_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: novara_players; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_players (
    telegram_user_id bigint NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    display_name text,
    declared_age_years smallint,
    age_attested_at timestamp with time zone,
    CONSTRAINT novara_players_adult_profile_check CHECK ((((display_name IS NULL) AND (declared_age_years IS NULL) AND (age_attested_at IS NULL)) OR ((display_name IS NOT NULL) AND ((char_length(display_name) >= 2) AND (char_length(display_name) <= 60)) AND ((declared_age_years >= 18) AND (declared_age_years <= 120)) AND (age_attested_at IS NOT NULL)))),
    CONSTRAINT novara_players_status_check CHECK ((status = ANY (ARRAY['active'::text, 'review'::text, 'suspended'::text]))),
    CONSTRAINT novara_players_telegram_user_id_check CHECK ((telegram_user_id > 0))
);


--
-- Name: novara_points_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_points_ledger (
    id bigint NOT NULL,
    telegram_user_id bigint NOT NULL,
    event_type text NOT NULL,
    points_delta integer NOT NULL,
    idempotency_key uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_points_ledger_event_type_check CHECK ((event_type = ANY (ARRAY['tap'::text, 'admin_adjustment'::text]))),
    CONSTRAINT novara_points_ledger_points_delta_check CHECK (((points_delta >= '-1000'::integer) AND (points_delta <= 1)))
);


--
-- Name: novara_points_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.novara_points_ledger ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.novara_points_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: novara_referral_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_referral_codes (
    telegram_user_id bigint NOT NULL,
    referral_code text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_referral_codes_referral_code_check CHECK ((referral_code ~ '^[a-f0-9]{16}$'::text))
);


--
-- Name: novara_referrals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_referrals (
    referred_user_id bigint NOT NULL,
    inviter_user_id bigint NOT NULL,
    referral_code text NOT NULL,
    referred_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_referrals_no_self_referral CHECK ((referred_user_id <> inviter_user_id))
);


--
-- Name: novara_security_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_security_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    telegram_user_id bigint,
    event_code text NOT NULL,
    severity text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_security_events_details_check CHECK (((jsonb_typeof(details) = 'object'::text) AND (pg_column_size(details) <= 4096))),
    CONSTRAINT novara_security_events_event_code_check CHECK ((event_code = ANY (ARRAY['daily_limit_reached'::text, 'turnstile_verification_rejected'::text, 'telegram_account_bound'::text, 'telegram_account_binding_rejected'::text]))),
    CONSTRAINT novara_security_events_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'low'::text, 'medium'::text, 'high'::text, 'critical'::text]))),
    CONSTRAINT novara_security_events_telegram_user_id_check CHECK (((telegram_user_id IS NULL) OR (telegram_user_id > 0)))
);


--
-- Name: novara_telegram_account_bindings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_telegram_account_bindings (
    telegram_user_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_verified_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone
);


--
-- Name: novara_token_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.novara_token_ledger (
    id bigint NOT NULL,
    beneficiary_user_id bigint NOT NULL,
    event_type text NOT NULL,
    amount numeric(24,8) NOT NULL,
    idempotency_key uuid DEFAULT gen_random_uuid() NOT NULL,
    source_event_id uuid NOT NULL,
    source_telegram_user_id bigint NOT NULL,
    referral_level smallint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT novara_token_ledger_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT novara_token_ledger_event_shape CHECK ((((event_type = 'mining'::text) AND (beneficiary_user_id = source_telegram_user_id) AND (referral_level IS NULL) AND (amount = (1)::numeric)) OR ((event_type = 'referral'::text) AND (beneficiary_user_id <> source_telegram_user_id) AND (referral_level IS NOT NULL) AND ((referral_level >= 1) AND (referral_level <= 6))))),
    CONSTRAINT novara_token_ledger_event_type_check CHECK ((event_type = ANY (ARRAY['mining'::text, 'referral'::text])))
);


--
-- Name: novara_token_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.novara_token_ledger ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.novara_token_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: novara_ai_findings novara_ai_findings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ai_findings
    ADD CONSTRAINT novara_ai_findings_pkey PRIMARY KEY (id);


--
-- Name: novara_championship_completions novara_championship_completions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_championship_completions
    ADD CONSTRAINT novara_championship_completions_pkey PRIMARY KEY (completion_order);


--
-- Name: novara_championship_completions novara_championship_completions_telegram_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_championship_completions
    ADD CONSTRAINT novara_championship_completions_telegram_user_id_key UNIQUE (telegram_user_id);


--
-- Name: novara_championship_ip_claims novara_championship_ip_claims_ip_digest_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_championship_ip_claims
    ADD CONSTRAINT novara_championship_ip_claims_ip_digest_key UNIQUE (ip_digest);


--
-- Name: novara_championship_ip_claims novara_championship_ip_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_championship_ip_claims
    ADD CONSTRAINT novara_championship_ip_claims_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_farm_action_rate_limits novara_farm_action_rate_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_action_rate_limits
    ADD CONSTRAINT novara_farm_action_rate_limits_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_farm_actions novara_farm_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_actions
    ADD CONSTRAINT novara_farm_actions_pkey PRIMARY KEY (action_id);


--
-- Name: novara_farm_animals novara_farm_animals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_animals
    ADD CONSTRAINT novara_farm_animals_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_barns novara_farm_barns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_barns
    ADD CONSTRAINT novara_farm_barns_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_farm_buildings novara_farm_buildings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_buildings
    ADD CONSTRAINT novara_farm_buildings_pkey PRIMARY KEY (telegram_user_id, building_id);


--
-- Name: novara_farm_cook_actions novara_farm_cook_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_cook_actions
    ADD CONSTRAINT novara_farm_cook_actions_pkey PRIMARY KEY (action_id);


--
-- Name: novara_farm_daily_chore_claims novara_farm_daily_chore_claims_action_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_chore_claims
    ADD CONSTRAINT novara_farm_daily_chore_claims_action_id_key UNIQUE (action_id);


--
-- Name: novara_farm_daily_chore_claims novara_farm_daily_chore_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_chore_claims
    ADD CONSTRAINT novara_farm_daily_chore_claims_pkey PRIMARY KEY (telegram_user_id, task_day, chore_id);


--
-- Name: novara_farm_daily_deliveries novara_farm_daily_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_deliveries
    ADD CONSTRAINT novara_farm_daily_deliveries_pkey PRIMARY KEY (telegram_user_id, task_day, order_no);


--
-- Name: novara_farm_daily_reward_schedules novara_farm_daily_reward_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_reward_schedules
    ADD CONSTRAINT novara_farm_daily_reward_schedules_pkey PRIMARY KEY (version);


--
-- Name: novara_farm_daily_sale_cap_config novara_farm_daily_sale_cap_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_sale_cap_config
    ADD CONSTRAINT novara_farm_daily_sale_cap_config_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_daily_token_claims novara_farm_daily_token_claims_action_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_token_claims
    ADD CONSTRAINT novara_farm_daily_token_claims_action_id_key UNIQUE (action_id);


--
-- Name: novara_farm_daily_token_claims novara_farm_daily_token_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_token_claims
    ADD CONSTRAINT novara_farm_daily_token_claims_pkey PRIMARY KEY (telegram_user_id, reward_day);


--
-- Name: novara_farm_fishing_actions novara_farm_fishing_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_actions
    ADD CONSTRAINT novara_farm_fishing_actions_pkey PRIMARY KEY (action_id);


--
-- Name: novara_farm_fishing_casts novara_farm_fishing_casts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_casts
    ADD CONSTRAINT novara_farm_fishing_casts_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_fishing_gear novara_farm_fishing_gear_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_gear
    ADD CONSTRAINT novara_farm_fishing_gear_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_farm_fruit_plots novara_farm_fruit_plots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fruit_plots
    ADD CONSTRAINT novara_farm_fruit_plots_pkey PRIMARY KEY (telegram_user_id, plot_index);


--
-- Name: novara_farm_fruit_timing_config novara_farm_fruit_timing_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fruit_timing_config
    ADD CONSTRAINT novara_farm_fruit_timing_config_pkey PRIMARY KEY (crop_id);


--
-- Name: novara_farm_gathering_daily novara_farm_gathering_daily_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_gathering_daily
    ADD CONSTRAINT novara_farm_gathering_daily_pkey PRIMARY KEY (telegram_user_id, resource_id, gather_day);


--
-- Name: novara_farm_inventory novara_farm_inventory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_inventory
    ADD CONSTRAINT novara_farm_inventory_pkey PRIMARY KEY (telegram_user_id, item_id);


--
-- Name: novara_farm_land_economy_config novara_farm_land_economy_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_land_economy_config
    ADD CONSTRAINT novara_farm_land_economy_config_pkey PRIMARY KEY (destination_land_level);


--
-- Name: novara_farm_market_listings novara_farm_market_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_listings
    ADD CONSTRAINT novara_farm_market_listings_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_market_trades novara_farm_market_trades_listing_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_trades
    ADD CONSTRAINT novara_farm_market_trades_listing_id_key UNIQUE (listing_id);


--
-- Name: novara_farm_market_trades novara_farm_market_trades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_trades
    ADD CONSTRAINT novara_farm_market_trades_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_plots novara_farm_plots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_plots
    ADD CONSTRAINT novara_farm_plots_pkey PRIMARY KEY (telegram_user_id, plot_index);


--
-- Name: novara_farm_seeds novara_farm_seeds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_seeds
    ADD CONSTRAINT novara_farm_seeds_pkey PRIMARY KEY (telegram_user_id, item_id);


--
-- Name: novara_farm_token_ledger novara_farm_token_ledger_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_token_ledger
    ADD CONSTRAINT novara_farm_token_ledger_idempotency_key_key UNIQUE (idempotency_key);


--
-- Name: novara_farm_token_ledger novara_farm_token_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_token_ledger
    ADD CONSTRAINT novara_farm_token_ledger_pkey PRIMARY KEY (id);


--
-- Name: novara_farm_tools novara_farm_tools_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_tools
    ADD CONSTRAINT novara_farm_tools_pkey PRIMARY KEY (telegram_user_id, tool_id);


--
-- Name: novara_farm_xp_daily novara_farm_xp_daily_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_xp_daily
    ADD CONSTRAINT novara_farm_xp_daily_pkey PRIMARY KEY (telegram_user_id, xp_day);


--
-- Name: novara_farms novara_farms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farms
    ADD CONSTRAINT novara_farms_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_game_challenges novara_game_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_game_challenges
    ADD CONSTRAINT novara_game_challenges_pkey PRIMARY KEY (challenge_id);


--
-- Name: novara_game_economy novara_game_economy_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_game_economy
    ADD CONSTRAINT novara_game_economy_pkey PRIMARY KEY (id);


--
-- Name: novara_ludo_matches novara_ludo_matches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_matches
    ADD CONSTRAINT novara_ludo_matches_pkey PRIMARY KEY (id);


--
-- Name: novara_ludo_wallet_ledger novara_ludo_wallet_event_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_wallet_ledger
    ADD CONSTRAINT novara_ludo_wallet_event_unique UNIQUE (match_id, telegram_user_id, event_type);


--
-- Name: novara_ludo_wallet_ledger novara_ludo_wallet_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_wallet_ledger
    ADD CONSTRAINT novara_ludo_wallet_ledger_pkey PRIMARY KEY (id);


--
-- Name: novara_players novara_players_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_players
    ADD CONSTRAINT novara_players_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_points_ledger novara_points_ledger_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_points_ledger
    ADD CONSTRAINT novara_points_ledger_idempotency_key_key UNIQUE (idempotency_key);


--
-- Name: novara_points_ledger novara_points_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_points_ledger
    ADD CONSTRAINT novara_points_ledger_pkey PRIMARY KEY (id);


--
-- Name: novara_referral_codes novara_referral_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referral_codes
    ADD CONSTRAINT novara_referral_codes_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_referral_codes novara_referral_codes_referral_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referral_codes
    ADD CONSTRAINT novara_referral_codes_referral_code_key UNIQUE (referral_code);


--
-- Name: novara_referrals novara_referrals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referrals
    ADD CONSTRAINT novara_referrals_pkey PRIMARY KEY (referred_user_id);


--
-- Name: novara_security_events novara_security_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_security_events
    ADD CONSTRAINT novara_security_events_pkey PRIMARY KEY (id);


--
-- Name: novara_telegram_account_bindings novara_telegram_account_bindings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_telegram_account_bindings
    ADD CONSTRAINT novara_telegram_account_bindings_pkey PRIMARY KEY (telegram_user_id);


--
-- Name: novara_token_ledger novara_token_ledger_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_token_ledger
    ADD CONSTRAINT novara_token_ledger_idempotency_key_key UNIQUE (idempotency_key);


--
-- Name: novara_token_ledger novara_token_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_token_ledger
    ADD CONSTRAINT novara_token_ledger_pkey PRIMARY KEY (id);


--
-- Name: novara_ai_findings_severity_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ai_findings_severity_time_idx ON public.novara_ai_findings USING btree (severity, created_at DESC);


--
-- Name: novara_ai_findings_status_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ai_findings_status_time_idx ON public.novara_ai_findings USING btree (status, created_at DESC);


--
-- Name: novara_challenges_player_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_challenges_player_time_idx ON public.novara_game_challenges USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_farm_actions_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_actions_user_idx ON public.novara_farm_actions USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_farm_animals_father_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_animals_father_id_idx ON public.novara_farm_animals USING btree (father_id) WHERE (father_id IS NOT NULL);


--
-- Name: novara_farm_animals_mother_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_animals_mother_id_idx ON public.novara_farm_animals USING btree (mother_id) WHERE (mother_id IS NOT NULL);


--
-- Name: novara_farm_animals_player_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_animals_player_idx ON public.novara_farm_animals USING btree (telegram_user_id, created_at);


--
-- Name: novara_farm_cook_actions_telegram_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_cook_actions_telegram_user_id_idx ON public.novara_farm_cook_actions USING btree (telegram_user_id);


--
-- Name: novara_farm_daily_deliveries_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_daily_deliveries_day_idx ON public.novara_farm_daily_deliveries USING btree (task_day);


--
-- Name: novara_farm_daily_token_claims_schedule_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_daily_token_claims_schedule_idx ON public.novara_farm_daily_token_claims USING btree (schedule_version, reward_day);


--
-- Name: novara_farm_fishing_actions_telegram_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_fishing_actions_telegram_user_id_idx ON public.novara_farm_fishing_actions USING btree (telegram_user_id);


--
-- Name: novara_farm_fishing_casts_player_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_fishing_casts_player_idx ON public.novara_farm_fishing_casts USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_farm_fishing_one_pending_cast_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX novara_farm_fishing_one_pending_cast_idx ON public.novara_farm_fishing_casts USING btree (telegram_user_id) WHERE (status = 'pending'::text);


--
-- Name: novara_farm_land_economy_reward_schedule_version_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_land_economy_reward_schedule_version_idx ON public.novara_farm_land_economy_config USING btree (reward_schedule_version) WHERE (reward_schedule_version IS NOT NULL);


--
-- Name: novara_farm_market_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_market_active_idx ON public.novara_farm_market_listings USING btree (created_at DESC) WHERE (status = 'active'::text);


--
-- Name: novara_farm_market_buyer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_market_buyer_idx ON public.novara_farm_market_listings USING btree (buyer_user_id, sold_at DESC) WHERE (buyer_user_id IS NOT NULL);


--
-- Name: novara_farm_market_seller_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_market_seller_idx ON public.novara_farm_market_listings USING btree (seller_user_id, status, created_at DESC);


--
-- Name: novara_farm_one_active_daily_reward_schedule_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX novara_farm_one_active_daily_reward_schedule_idx ON public.novara_farm_daily_reward_schedules USING btree (active) WHERE (active = true);


--
-- Name: novara_farm_token_ledger_user_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_token_ledger_user_time_idx ON public.novara_farm_token_ledger USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_farm_trades_buyer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_trades_buyer_idx ON public.novara_farm_market_trades USING btree (buyer_user_id, created_at DESC);


--
-- Name: novara_farm_trades_seller_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_trades_seller_idx ON public.novara_farm_market_trades USING btree (seller_user_id, created_at DESC);


--
-- Name: novara_farm_xp_daily_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_farm_xp_daily_day_idx ON public.novara_farm_xp_daily USING btree (xp_day);


--
-- Name: novara_ludo_current_turn_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_current_turn_idx ON public.novara_ludo_matches USING btree (current_turn_user_id);


--
-- Name: novara_ludo_player_history_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_player_history_idx ON public.novara_ludo_matches USING btree (player_one_id, player_two_id, created_at DESC);


--
-- Name: novara_ludo_player_two_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_player_two_idx ON public.novara_ludo_matches USING btree (player_two_id);


--
-- Name: novara_ludo_waiting_queue_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_waiting_queue_idx ON public.novara_ludo_matches USING btree (stake_amount, created_at) WHERE ((status = 'waiting'::text) AND (player_two_id IS NULL));


--
-- Name: novara_ludo_wallet_player_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_wallet_player_idx ON public.novara_ludo_wallet_ledger USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_ludo_winner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_ludo_winner_idx ON public.novara_ludo_matches USING btree (winner_user_id);


--
-- Name: novara_points_user_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_points_user_time_idx ON public.novara_points_ledger USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_referrals_inviter_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_referrals_inviter_idx ON public.novara_referrals USING btree (inviter_user_id, referred_at DESC);


--
-- Name: novara_security_events_severity_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_security_events_severity_time_idx ON public.novara_security_events USING btree (severity, created_at DESC);


--
-- Name: novara_security_events_user_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_security_events_user_time_idx ON public.novara_security_events USING btree (telegram_user_id, created_at DESC);


--
-- Name: novara_token_ledger_beneficiary_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_token_ledger_beneficiary_time_idx ON public.novara_token_ledger USING btree (beneficiary_user_id, created_at DESC);


--
-- Name: novara_token_ledger_mining_source_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX novara_token_ledger_mining_source_unique ON public.novara_token_ledger USING btree (source_event_id, source_telegram_user_id) WHERE (event_type = 'mining'::text);


--
-- Name: novara_token_ledger_mining_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_token_ledger_mining_time_idx ON public.novara_token_ledger USING btree (created_at DESC) WHERE (event_type = 'mining'::text);


--
-- Name: novara_token_ledger_referral_credit_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX novara_token_ledger_referral_credit_unique ON public.novara_token_ledger USING btree (source_event_id, source_telegram_user_id, beneficiary_user_id, referral_level) WHERE (event_type = 'referral'::text);


--
-- Name: novara_token_ledger_source_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX novara_token_ledger_source_user_idx ON public.novara_token_ledger USING btree (source_telegram_user_id);


--
-- Name: novara_farms novara_championship_first_completion_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER novara_championship_first_completion_trigger AFTER UPDATE OF xp ON public.novara_farms FOR EACH ROW WHEN ((new.xp IS DISTINCT FROM old.xp)) EXECUTE FUNCTION public.novara_championship_record_first_completion();


--
-- Name: novara_farm_animals novara_farm_animal_assign_sex; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER novara_farm_animal_assign_sex BEFORE INSERT ON public.novara_farm_animals FOR EACH ROW WHEN (((new.mother_id IS NULL) AND (new.father_id IS NULL))) EXECUTE FUNCTION public.novara_farm_assign_animal_sex();


--
-- Name: novara_championship_completions novara_championship_completions_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_championship_completions
    ADD CONSTRAINT novara_championship_completions_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_action_rate_limits novara_farm_action_rate_limits_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_action_rate_limits
    ADD CONSTRAINT novara_farm_action_rate_limits_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE CASCADE;


--
-- Name: novara_farm_actions novara_farm_actions_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_actions
    ADD CONSTRAINT novara_farm_actions_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_animals novara_farm_animals_father_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_animals
    ADD CONSTRAINT novara_farm_animals_father_id_fkey FOREIGN KEY (father_id) REFERENCES public.novara_farm_animals(id) ON DELETE RESTRICT;


--
-- Name: novara_farm_animals novara_farm_animals_mother_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_animals
    ADD CONSTRAINT novara_farm_animals_mother_id_fkey FOREIGN KEY (mother_id) REFERENCES public.novara_farm_animals(id) ON DELETE RESTRICT;


--
-- Name: novara_farm_animals novara_farm_animals_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_animals
    ADD CONSTRAINT novara_farm_animals_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_barns novara_farm_barns_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_barns
    ADD CONSTRAINT novara_farm_barns_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_buildings novara_farm_buildings_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_buildings
    ADD CONSTRAINT novara_farm_buildings_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_cook_actions novara_farm_cook_actions_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_cook_actions
    ADD CONSTRAINT novara_farm_cook_actions_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_daily_chore_claims novara_farm_daily_chore_claims_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_chore_claims
    ADD CONSTRAINT novara_farm_daily_chore_claims_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_daily_deliveries novara_farm_daily_deliveries_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_deliveries
    ADD CONSTRAINT novara_farm_daily_deliveries_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_daily_token_claims novara_farm_daily_token_claims_schedule_version_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_token_claims
    ADD CONSTRAINT novara_farm_daily_token_claims_schedule_version_fkey FOREIGN KEY (schedule_version) REFERENCES public.novara_farm_daily_reward_schedules(version) ON DELETE RESTRICT;


--
-- Name: novara_farm_daily_token_claims novara_farm_daily_token_claims_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_daily_token_claims
    ADD CONSTRAINT novara_farm_daily_token_claims_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_fishing_actions novara_farm_fishing_actions_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_actions
    ADD CONSTRAINT novara_farm_fishing_actions_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_fishing_casts novara_farm_fishing_casts_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_casts
    ADD CONSTRAINT novara_farm_fishing_casts_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_fishing_gear novara_farm_fishing_gear_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fishing_gear
    ADD CONSTRAINT novara_farm_fishing_gear_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_fruit_plots novara_farm_fruit_plots_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_fruit_plots
    ADD CONSTRAINT novara_farm_fruit_plots_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_gathering_daily novara_farm_gathering_daily_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_gathering_daily
    ADD CONSTRAINT novara_farm_gathering_daily_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_inventory novara_farm_inventory_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_inventory
    ADD CONSTRAINT novara_farm_inventory_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_land_economy_config novara_farm_land_config_reward_schedule_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_land_economy_config
    ADD CONSTRAINT novara_farm_land_config_reward_schedule_fk FOREIGN KEY (reward_schedule_version) REFERENCES public.novara_farm_daily_reward_schedules(version) ON UPDATE RESTRICT ON DELETE RESTRICT;


--
-- Name: novara_farm_market_listings novara_farm_market_listings_buyer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_listings
    ADD CONSTRAINT novara_farm_market_listings_buyer_user_id_fkey FOREIGN KEY (buyer_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_market_listings novara_farm_market_listings_seller_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_listings
    ADD CONSTRAINT novara_farm_market_listings_seller_user_id_fkey FOREIGN KEY (seller_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_market_trades novara_farm_market_trades_buyer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_trades
    ADD CONSTRAINT novara_farm_market_trades_buyer_user_id_fkey FOREIGN KEY (buyer_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_market_trades novara_farm_market_trades_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_trades
    ADD CONSTRAINT novara_farm_market_trades_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.novara_farm_market_listings(id) ON DELETE RESTRICT;


--
-- Name: novara_farm_market_trades novara_farm_market_trades_seller_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_market_trades
    ADD CONSTRAINT novara_farm_market_trades_seller_user_id_fkey FOREIGN KEY (seller_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_plots novara_farm_plots_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_plots
    ADD CONSTRAINT novara_farm_plots_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_seeds novara_farm_seeds_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_seeds
    ADD CONSTRAINT novara_farm_seeds_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_token_ledger novara_farm_token_ledger_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_token_ledger
    ADD CONSTRAINT novara_farm_token_ledger_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_tools novara_farm_tools_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_tools
    ADD CONSTRAINT novara_farm_tools_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farm_xp_daily novara_farm_xp_daily_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farm_xp_daily
    ADD CONSTRAINT novara_farm_xp_daily_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_farms(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_farms novara_farms_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_farms
    ADD CONSTRAINT novara_farms_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_game_challenges novara_game_challenges_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_game_challenges
    ADD CONSTRAINT novara_game_challenges_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_matches novara_ludo_matches_current_turn_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_matches
    ADD CONSTRAINT novara_ludo_matches_current_turn_user_id_fkey FOREIGN KEY (current_turn_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_matches novara_ludo_matches_player_one_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_matches
    ADD CONSTRAINT novara_ludo_matches_player_one_id_fkey FOREIGN KEY (player_one_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_matches novara_ludo_matches_player_two_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_matches
    ADD CONSTRAINT novara_ludo_matches_player_two_id_fkey FOREIGN KEY (player_two_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_matches novara_ludo_matches_winner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_matches
    ADD CONSTRAINT novara_ludo_matches_winner_user_id_fkey FOREIGN KEY (winner_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_wallet_ledger novara_ludo_wallet_ledger_match_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_wallet_ledger
    ADD CONSTRAINT novara_ludo_wallet_ledger_match_id_fkey FOREIGN KEY (match_id) REFERENCES public.novara_ludo_matches(id) ON DELETE RESTRICT;


--
-- Name: novara_ludo_wallet_ledger novara_ludo_wallet_ledger_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_ludo_wallet_ledger
    ADD CONSTRAINT novara_ludo_wallet_ledger_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_points_ledger novara_points_ledger_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_points_ledger
    ADD CONSTRAINT novara_points_ledger_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_referral_codes novara_referral_codes_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referral_codes
    ADD CONSTRAINT novara_referral_codes_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_referrals novara_referrals_inviter_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referrals
    ADD CONSTRAINT novara_referrals_inviter_user_id_fkey FOREIGN KEY (inviter_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_referrals novara_referrals_referred_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_referrals
    ADD CONSTRAINT novara_referrals_referred_user_id_fkey FOREIGN KEY (referred_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_telegram_account_bindings novara_telegram_account_bindings_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_telegram_account_bindings
    ADD CONSTRAINT novara_telegram_account_bindings_telegram_user_id_fkey FOREIGN KEY (telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_token_ledger novara_token_ledger_beneficiary_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_token_ledger
    ADD CONSTRAINT novara_token_ledger_beneficiary_user_id_fkey FOREIGN KEY (beneficiary_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_token_ledger novara_token_ledger_source_telegram_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.novara_token_ledger
    ADD CONSTRAINT novara_token_ledger_source_telegram_user_id_fkey FOREIGN KEY (source_telegram_user_id) REFERENCES public.novara_players(telegram_user_id) ON DELETE RESTRICT;


--
-- Name: novara_ai_findings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_ai_findings ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_championship_completions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_championship_completions ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_championship_ip_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_championship_ip_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_action_rate_limits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_action_rate_limits ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_actions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_actions ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_animals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_animals ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_barns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_barns ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_buildings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_buildings ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_cook_actions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_cook_actions ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_daily_chore_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_daily_chore_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_daily_deliveries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_daily_deliveries ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_daily_reward_schedules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_daily_reward_schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_daily_sale_cap_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_daily_sale_cap_config ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_daily_token_claims; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_daily_token_claims ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_fishing_actions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_fishing_actions ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_fishing_casts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_fishing_casts ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_fishing_gear; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_fishing_gear ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_fruit_plots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_fruit_plots ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_fruit_timing_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_fruit_timing_config ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_gathering_daily; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_gathering_daily ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_inventory; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_inventory ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_land_economy_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_land_economy_config ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_market_listings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_market_listings ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_market_trades; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_market_trades ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_plots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_plots ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_seeds; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_seeds ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_token_ledger; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_token_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_tools; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_tools ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farm_xp_daily; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farm_xp_daily ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_farms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_farms ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_game_challenges; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_game_challenges ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_game_economy; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_game_economy ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_ludo_matches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_ludo_matches ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_ludo_wallet_ledger; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_ludo_wallet_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_players; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_players ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_points_ledger; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_points_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_referral_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_referral_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_referrals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_referrals ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_security_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_security_events ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_telegram_account_bindings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_telegram_account_bindings ENABLE ROW LEVEL SECURITY;

--
-- Name: novara_token_ledger; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.novara_token_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION novara_apply_referral_code(p_telegram_user_id bigint, p_referral_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_apply_referral_code(p_telegram_user_id bigint, p_referral_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_apply_referral_code(p_telegram_user_id bigint, p_referral_code text) TO service_role;


--
-- Name: FUNCTION novara_award_tap(p_telegram_user_id bigint, p_tap_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_award_tap(p_telegram_user_id bigint, p_tap_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION novara_bind_telegram_account(p_telegram_user_id bigint, p_referral_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_bind_telegram_account(p_telegram_user_id bigint, p_referral_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_bind_telegram_account(p_telegram_user_id bigint, p_referral_code text) TO service_role;


--
-- Name: FUNCTION novara_championship_claim_ip(p_telegram_user_id bigint, p_ip_digest text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_championship_claim_ip(p_telegram_user_id bigint, p_ip_digest text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_championship_claim_ip(p_telegram_user_id bigint, p_ip_digest text) TO service_role;


--
-- Name: FUNCTION novara_championship_get_first_verified_completion(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_championship_get_first_verified_completion() FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_championship_get_first_verified_completion() TO service_role;


--
-- Name: FUNCTION novara_championship_record_eligible_completion(p_telegram_user_id bigint, p_xp bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_championship_record_eligible_completion(p_telegram_user_id bigint, p_xp bigint) FROM PUBLIC;


--
-- Name: FUNCTION novara_championship_record_first_completion(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_championship_record_first_completion() FROM PUBLIC;


--
-- Name: FUNCTION novara_claim_mining(p_telegram_user_id bigint, p_claim_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_claim_mining(p_telegram_user_id bigint, p_claim_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_claim_mining(p_telegram_user_id bigint, p_claim_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_animal_action(p_telegram_user_id bigint, p_action text, p_animal_type text, p_animal_id uuid, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_animal_action(p_telegram_user_id bigint, p_action text, p_animal_type text, p_animal_id uuid, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_animal_action(p_telegram_user_id bigint, p_action text, p_animal_type text, p_animal_id uuid, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_assign_animal_sex(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_assign_animal_sex() FROM PUBLIC;


--
-- Name: FUNCTION novara_farm_award_xp(p_telegram_user_id bigint, p_requested_xp integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_award_xp(p_telegram_user_id bigint, p_requested_xp integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_award_xp(p_telegram_user_id bigint, p_requested_xp integer) TO service_role;


--
-- Name: FUNCTION novara_farm_breed_animals(p_telegram_user_id bigint, p_mother_id uuid, p_father_id uuid, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_breed_animals(p_telegram_user_id bigint, p_mother_id uuid, p_father_id uuid, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_breed_animals(p_telegram_user_id bigint, p_mother_id uuid, p_father_id uuid, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_claim_chore(p_telegram_user_id bigint, p_chore_id text, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_claim_chore(p_telegram_user_id bigint, p_chore_id text, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_claim_chore(p_telegram_user_id bigint, p_chore_id text, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_cook(p_telegram_user_id bigint, p_recipe_id text, p_quantity integer, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_cook(p_telegram_user_id bigint, p_recipe_id text, p_quantity integer, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_cook(p_telegram_user_id bigint, p_recipe_id text, p_quantity integer, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_crop_seasons(p_crop_id text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_crop_seasons(p_crop_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_crop_seasons(p_crop_id text) TO service_role;


--
-- Name: FUNCTION novara_farm_daily_delivery_crop(p_level integer, p_season text, p_telegram_user_id bigint, p_task_day date, p_order_no integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_daily_delivery_crop(p_level integer, p_season text, p_telegram_user_id bigint, p_task_day date, p_order_no integer) FROM PUBLIC;


--
-- Name: FUNCTION novara_farm_fishing_action(p_telegram_user_id bigint, p_action text, p_habitat text, p_quantity integer, p_cast_id uuid, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_fishing_action(p_telegram_user_id bigint, p_action text, p_habitat text, p_quantity integer, p_cast_id uuid, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_fishing_action(p_telegram_user_id bigint, p_action text, p_habitat text, p_quantity integer, p_cast_id uuid, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_fruit_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_fruit_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_fruit_action(p_telegram_user_id bigint, p_action text, p_plot_index integer, p_crop_id text, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_get_animal_state(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_animal_state(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_animal_state(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_get_daily_board(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_daily_board(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_daily_board(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_get_fishing_state(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_fishing_state(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_fishing_state(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_get_progression(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_progression(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_progression(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_get_season(p_at timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_season(p_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_season(p_at timestamp with time zone) TO service_role;


--
-- Name: FUNCTION novara_farm_get_state(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_state(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_state(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_get_workshop_state(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_get_workshop_state(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_get_workshop_state(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_level_from_xp(p_total_xp bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_level_from_xp(p_total_xp bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_level_from_xp(p_total_xp bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_market_action(p_telegram_user_id bigint, p_action text, p_action_id uuid, p_listing_id uuid, p_item_id text, p_quantity integer, p_price_each numeric); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_market_action(p_telegram_user_id bigint, p_action text, p_action_id uuid, p_listing_id uuid, p_item_id text, p_quantity integer, p_price_each numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_market_action(p_telegram_user_id bigint, p_action text, p_action_id uuid, p_listing_id uuid, p_item_id text, p_quantity integer, p_price_each numeric) TO service_role;


--
-- Name: FUNCTION novara_farm_produce_animal_feed(p_telegram_user_id bigint, p_batches integer, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_produce_animal_feed(p_telegram_user_id bigint, p_batches integer, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_produce_animal_feed(p_telegram_user_id bigint, p_batches integer, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_sell_crop(p_telegram_user_id bigint, p_item_id text, p_quantity integer, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_sell_crop(p_telegram_user_id bigint, p_item_id text, p_quantity integer, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_sell_crop(p_telegram_user_id bigint, p_item_id text, p_quantity integer, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_upgrade_barn(p_telegram_user_id bigint, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_upgrade_barn(p_telegram_user_id bigint, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_upgrade_barn(p_telegram_user_id bigint, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_upgrade_building(p_telegram_user_id bigint, p_building_id text, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_upgrade_building(p_telegram_user_id bigint, p_building_id text, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_upgrade_building(p_telegram_user_id bigint, p_building_id text, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_upgrade_land(p_telegram_user_id bigint, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_upgrade_land(p_telegram_user_id bigint, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_upgrade_land(p_telegram_user_id bigint, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_wallet_adjustment(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_wallet_adjustment(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_wallet_adjustment(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_farm_workshop_action(p_telegram_user_id bigint, p_action text, p_item_id text, p_quantity integer, p_action_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_workshop_action(p_telegram_user_id bigint, p_action text, p_item_id text, p_quantity integer, p_action_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_workshop_action(p_telegram_user_id bigint, p_action text, p_item_id text, p_quantity integer, p_action_id uuid) TO service_role;


--
-- Name: FUNCTION novara_farm_xp_required(p_current_level integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_farm_xp_required(p_current_level integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_farm_xp_required(p_current_level integer) TO service_role;


--
-- Name: FUNCTION novara_get_player_stats(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_get_player_stats(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_get_player_stats(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_get_public_tokenomics(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_get_public_tokenomics() FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_get_public_tokenomics() TO service_role;


--
-- Name: FUNCTION novara_ludo_wallet_adjustment(p_telegram_user_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_ludo_wallet_adjustment(p_telegram_user_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_ludo_wallet_adjustment(p_telegram_user_id bigint) TO service_role;


--
-- Name: FUNCTION novara_save_player_profile(p_telegram_user_id bigint, p_player_name text, p_age_years smallint, p_adult_attested boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_save_player_profile(p_telegram_user_id bigint, p_player_name text, p_age_years smallint, p_adult_attested boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_save_player_profile(p_telegram_user_id bigint, p_player_name text, p_age_years smallint, p_adult_attested boolean) TO service_role;


--
-- Name: FUNCTION novara_solve_challenge(p_telegram_user_id bigint, p_challenge_id uuid, p_choice text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.novara_solve_challenge(p_telegram_user_id bigint, p_challenge_id uuid, p_choice text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.novara_solve_challenge(p_telegram_user_id bigint, p_challenge_id uuid, p_choice text) TO service_role;


--
-- Name: TABLE novara_ai_findings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.novara_ai_findings TO service_role;


--
-- Name: TABLE novara_ludo_matches; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.novara_ludo_matches TO service_role;


--
-- Name: TABLE novara_ludo_wallet_ledger; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.novara_ludo_wallet_ledger TO service_role;


--
-- Name: SEQUENCE novara_ludo_wallet_ledger_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.novara_ludo_wallet_ledger_id_seq TO service_role;


--
-- Name: TABLE novara_security_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.novara_security_events TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--

\unrestrict rR9CuGRUH8aV3k8FNeqZp7ZGBKrgedaNWM5tYjRIMzaXalpYMsCXTFfmzBkmI6e

