-- NOVARA Staging-only disposable eligible Farming identities for authenticated load tests.
-- Apply only to Supabase project NOVARA-STAGING (hzritlnejleigokmrimy).
-- These helpers are never part of Production migrations or application runtime.

create or replace function public.novara_staging_loadtest_cleanup_run(p_run_id bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_base bigint;
  v_prefix text;
  v_ids bigint[];
  v_removed integer;
begin
  if p_run_id is null or p_run_id <= 0 then
    raise exception 'A positive Staging CI run ID is required.';
  end if;

  v_base := 8000000000000000 + (p_run_id % 1000000) * 100;
  v_prefix := 'NOVARA_STAGING_CI_FARMLOAD_' || p_run_id::text || '_';

  -- Refuse to touch a reserved ID if its player marker does not match this run.
  if exists (
    select 1
    from public.novara_players p
    where p.telegram_user_id between v_base + 1 and v_base + 25
      and p.display_name is distinct from
        v_prefix || pg_catalog.lpad((p.telegram_user_id - v_base)::text, 2, '0')
  ) then
    raise exception 'Reserved Staging load-test ID collision; cleanup stopped safely.';
  end if;

  select pg_catalog.array_agg(p.telegram_user_id order by p.telegram_user_id)
    into v_ids
  from public.novara_players p
  where p.telegram_user_id between v_base + 1 and v_base + 25
    and p.display_name = v_prefix || pg_catalog.lpad((p.telegram_user_id - v_base)::text, 2, '0');

  if v_ids is null or pg_catalog.cardinality(v_ids) = 0 then
    return 0;
  end if;

  -- Remove any possible trade/listing dependencies first.
  delete from public.novara_farm_market_trades
    where buyer_user_id = any(v_ids) or seller_user_id = any(v_ids);
  delete from public.novara_farm_market_listings
    where seller_user_id = any(v_ids) or buyer_user_id = any(v_ids);

  -- Animal lineage is self-referencing; clear only test-owned lineage before deletion.
  update public.novara_farm_animals
    set mother_id = null, father_id = null
    where telegram_user_id = any(v_ids);
  delete from public.novara_farm_animals where telegram_user_id = any(v_ids);

  -- All rows whose parent is novara_farms.
  delete from public.novara_farm_action_rate_limits where telegram_user_id = any(v_ids);
  delete from public.novara_farm_barns where telegram_user_id = any(v_ids);
  delete from public.novara_farm_buildings where telegram_user_id = any(v_ids);
  delete from public.novara_farm_cook_actions where telegram_user_id = any(v_ids);
  delete from public.novara_farm_daily_chore_claims where telegram_user_id = any(v_ids);
  delete from public.novara_farm_daily_deliveries where telegram_user_id = any(v_ids);
  delete from public.novara_farm_fishing_actions where telegram_user_id = any(v_ids);
  delete from public.novara_farm_fishing_casts where telegram_user_id = any(v_ids);
  delete from public.novara_farm_fishing_gear where telegram_user_id = any(v_ids);
  delete from public.novara_farm_fruit_plots where telegram_user_id = any(v_ids);
  delete from public.novara_farm_gathering_daily where telegram_user_id = any(v_ids);
  delete from public.novara_farm_inventory where telegram_user_id = any(v_ids);
  delete from public.novara_farm_plots where telegram_user_id = any(v_ids);
  delete from public.novara_farm_seeds where telegram_user_id = any(v_ids);
  delete from public.novara_farm_tools where telegram_user_id = any(v_ids);
  delete from public.novara_farm_xp_daily where telegram_user_id = any(v_ids);

  -- All remaining rows directly linked to the disposable player IDs.
  delete from public.novara_championship_completions where telegram_user_id = any(v_ids);
  delete from public.novara_farm_actions where telegram_user_id = any(v_ids);
  delete from public.novara_farm_daily_token_claims where telegram_user_id = any(v_ids);
  delete from public.novara_farm_token_ledger where telegram_user_id = any(v_ids);
  delete from public.novara_game_challenges where telegram_user_id = any(v_ids);
  delete from public.novara_points_ledger where telegram_user_id = any(v_ids);
  delete from public.novara_referral_codes where telegram_user_id = any(v_ids);
  delete from public.novara_referrals
    where referred_user_id = any(v_ids) or inviter_user_id = any(v_ids);
  delete from public.novara_telegram_account_bindings where telegram_user_id = any(v_ids);
  delete from public.novara_token_ledger
    where beneficiary_user_id = any(v_ids) or source_telegram_user_id = any(v_ids);
  delete from public.novara_wallet_balance_adjustments where telegram_user_id = any(v_ids);

  delete from public.novara_farms where telegram_user_id = any(v_ids);
  delete from public.novara_players where telegram_user_id = any(v_ids);

  select pg_catalog.cardinality(v_ids) into v_removed;

  if exists (select 1 from public.novara_players where telegram_user_id = any(v_ids))
     or exists (select 1 from public.novara_farms where telegram_user_id = any(v_ids)) then
    raise exception 'Staging load-test cleanup verification failed; residual player/farm rows remain.';
  end if;

  return v_removed;
end;
$function$;

create or replace function public.novara_staging_loadtest_cleanup(p_run_id bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_run_id bigint;
  v_removed integer := 0;
  v_total integer := 0;
begin
  if p_run_id is not null then
    v_removed := public.novara_staging_loadtest_cleanup_run(p_run_id);
    return pg_catalog.jsonb_build_object('ok', true, 'removedPlayers', v_removed);
  end if;

  -- A serialized Staging workflow calls the all-fixtures cleanup before each run.
  for v_run_id in
    select distinct pg_catalog.substring(p.display_name from
      '^NOVARA_STAGING_CI_FARMLOAD_([0-9]+)_[0-9]{2}$')::bigint
    from public.novara_players p
    where p.display_name ~ '^NOVARA_STAGING_CI_FARMLOAD_[0-9]+_[0-9]{2}$'
    order by 1
  loop
    v_removed := public.novara_staging_loadtest_cleanup_run(v_run_id);
    v_total := v_total + v_removed;
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'removedPlayers', v_total, 'scope', 'tagged Staging CI fixtures only');
end;
$function$;

create or replace function public.novara_staging_loadtest_prepare(p_run_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_base bigint;
  v_prefix text;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_ids bigint[];
begin
  if p_run_id is null or p_run_id <= 0 then
    raise exception 'A positive Staging CI run ID is required.';
  end if;

  v_base := 8000000000000000 + (p_run_id % 1000000) * 100;
  v_prefix := 'NOVARA_STAGING_CI_FARMLOAD_' || p_run_id::text || '_';

  if exists (
    select 1 from public.novara_players p
    where p.telegram_user_id between v_base + 1 and v_base + 25
  ) then
    raise exception 'Reserved Staging load-test IDs are already occupied; no rows were created.';
  end if;

  insert into public.novara_players
    (telegram_user_id, status, display_name, declared_age_years, age_attested_at)
  select
    v_base + n,
    'active',
    v_prefix || pg_catalog.lpad(n::text, 2, '0'),
    25,
    v_now
  from pg_catalog.generate_series(1, 25) as n;

  insert into public.novara_telegram_account_bindings (telegram_user_id)
  select v_base + n
  from pg_catalog.generate_series(1, 25) as n;

  select pg_catalog.array_agg(v_base + n order by n)
    into v_ids
  from pg_catalog.generate_series(1, 25) as n;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'runId', p_run_id,
    'count', pg_catalog.cardinality(v_ids),
    'telegramUserIds', to_jsonb(v_ids),
    'markerPrefix', v_prefix,
    'scope', 'NOVARA-STAGING only'
  );
end;
$function$;

-- Public schema RPCs must not be callable by app users. Only server-side service_role can call them.
revoke all on function public.novara_staging_loadtest_cleanup_run(bigint) from public, anon, authenticated, service_role;
revoke all on function public.novara_staging_loadtest_cleanup(bigint) from public, anon, authenticated;
revoke all on function public.novara_staging_loadtest_prepare(bigint) from public, anon, authenticated;
grant execute on function public.novara_staging_loadtest_cleanup(bigint) to service_role;
grant execute on function public.novara_staging_loadtest_prepare(bigint) to service_role;

-- Keep the internal helper callable by its owner inside the SECURITY DEFINER wrappers only.
