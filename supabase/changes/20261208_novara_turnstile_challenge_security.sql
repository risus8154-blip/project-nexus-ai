-- Server-side Cloudflare Turnstile verification is required to solve a challenge.
-- Challenge target/options are never returned by the tap RPC.
-- Both functions are SECURITY DEFINER with an empty search_path.
-- EXECUTE is restricted to service_role.
CREATE OR REPLACE FUNCTION public.novara_award_tap(p_telegram_user_id bigint, p_device_id_hash text, p_tap_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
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
      (telegram_user_id, device_id_hash, target_choice, options, expires_at)
    values
      (p_telegram_user_id, p_device_id_hash, v_target, v_options, v_now + interval '90 seconds')
    returning challenge_id into v_challenge_id;
    return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points,
      'todayPoints', v_today,
      'challenge', jsonb_build_object('id', v_challenge_id));
  end if;

  return jsonb_build_object('ok', true, 'duplicate', false, 'points', v_points, 'todayPoints', v_today);
end;
$function$;

CREATE OR REPLACE FUNCTION public.novara_solve_challenge(p_telegram_user_id bigint, p_device_id_hash text, p_challenge_id uuid, p_choice text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_challenge public.novara_game_challenges%rowtype;
  v_now timestamptz := clock_timestamp();
  v_player_status text;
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
  if p_choice is distinct from 'TURNSTILE_VERIFIED' then
    return jsonb_build_object('ok', false, 'code', 'invalid_verification');
  end if;
  update public.novara_game_challenges set status = 'solved', solved_at = v_now
    where challenge_id = p_challenge_id;
  return jsonb_build_object('ok', true, 'solved', true);
end;
$function$;
