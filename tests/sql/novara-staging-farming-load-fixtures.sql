begin;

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
  v_residual bigint;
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

  -- Verify every test-owned financial and market dependency is gone, not just
  -- the parent player/farm records. This includes both settlement ledgers and
  -- temporary market-buyer funding adjustments.
  select
      (select count(*) from public.novara_farm_market_trades
       where buyer_user_id = any(v_ids) or seller_user_id = any(v_ids))
    + (select count(*) from public.novara_farm_market_listings
       where seller_user_id = any(v_ids) or buyer_user_id = any(v_ids))
    + (select count(*) from public.novara_farm_token_ledger
       where telegram_user_id = any(v_ids))
    + (select count(*) from public.novara_wallet_balance_adjustments
       where telegram_user_id = any(v_ids))
    + (select count(*) from public.novara_token_ledger
       where beneficiary_user_id = any(v_ids) or source_telegram_user_id = any(v_ids))
    + (select count(*) from public.novara_farms
       where telegram_user_id = any(v_ids))
    + (select count(*) from public.novara_players
       where telegram_user_id = any(v_ids))
    into v_residual;

  if v_residual <> 0 then
    raise exception 'Staging load-test cleanup verification failed: % dependent financial/market/player rows remain.', v_residual;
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
    select distinct pg_catalog.split_part(p.display_name, '_', 5)::bigint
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


-- Fund only the twelve even-ID buyers for the paired market settlement test.
-- This is a temporary, run-tagged wallet adjustment on disposable Staging players;
-- the existing cleanup removes it by the exact reserved player-ID set.
create or replace function public.novara_staging_market_loadtest_fund(p_run_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_base bigint;
  v_prefix text;
  v_count integer;
begin
  if p_run_id is null or p_run_id <= 0 then
    raise exception 'A positive Staging CI run ID is required.';
  end if;
  v_base := 8000000000000000 + (p_run_id % 1000000) * 100;
  v_prefix := 'NOVARA_STAGING_CI_FARMLOAD_' || p_run_id::text || '_';

  select count(*) into v_count
  from public.novara_players p
  join public.novara_telegram_account_bindings b using (telegram_user_id)
  where p.telegram_user_id between v_base + 1 and v_base + 25
    and p.display_name = v_prefix || pg_catalog.lpad((p.telegram_user_id - v_base)::text, 2, '0')
    and p.status = 'active'
    and p.declared_age_years between 18 and 120
    and p.age_attested_at is not null
    and b.revoked_at is null;
  if v_count <> 25 then
    raise exception 'Expected exactly 25 eligible, correctly tagged Staging identities; found %.', v_count;
  end if;

  if exists (
    select 1 from public.novara_wallet_balance_adjustments
    where telegram_user_id between v_base + 1 and v_base + 25
      and adjustment_key like 'NOVARA_STAGING_MARKET_BUY_' || p_run_id::text || '_%'
  ) then
    raise exception 'Staging market test funding already exists for this run; refusing duplicate funding.';
  end if;

  insert into public.novara_wallet_balance_adjustments
    (telegram_user_id, adjustment_key, amount)
  select
    v_base + (pair_no * 2),
    'NOVARA_STAGING_MARKET_BUY_' || p_run_id::text || '_' || pg_catalog.lpad(pair_no::text, 2, '0'),
    10.00
  from pg_catalog.generate_series(1, 12) as pair_no;

  return pg_catalog.jsonb_build_object(
    'ok', true, 'runId', p_run_id, 'fundedBuyers', 12,
    'testBalanceEach', 10.00, 'totalTestBalance', 120.00,
    'scope', 'tagged NOVARA-STAGING disposable buyers only'
  );
end;
$function$;

-- Verify actual market settlement rows before cleanup deletes the disposable fixtures.
create or replace function public.novara_staging_market_loadtest_verify(p_run_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_base bigint;
  v_prefix text;
  v_trades integer;
  v_buyer_debits integer;
  v_seller_credits integer;
  v_funding_rows integer;
  v_core_ledger_rows integer;
begin
  if p_run_id is null or p_run_id <= 0 then
    raise exception 'A positive Staging CI run ID is required.';
  end if;
  v_base := 8000000000000000 + (p_run_id % 1000000) * 100;
  v_prefix := 'NOVARA_STAGING_CI_FARMLOAD_' || p_run_id::text || '_';

  if (select count(*) from public.novara_players p
      where p.telegram_user_id between v_base + 1 and v_base + 25
        and p.display_name = v_prefix || pg_catalog.lpad((p.telegram_user_id - v_base)::text, 2, '0')) <> 25 then
    raise exception 'Staging market verification refused: disposable identity marker set is incomplete.';
  end if;

  select count(*) into v_trades
  from public.novara_farm_market_trades t
  where t.item_id in ('sunflower', 'potato') and t.quantity = 1 and t.total_price = 0.01
    and t.seller_user_id between v_base + 1 and v_base + 23
    and mod(t.seller_user_id - v_base, 2) = 1
    and t.buyer_user_id = t.seller_user_id + 1;

  select count(*) into v_buyer_debits
  from public.novara_farm_token_ledger l
  join public.novara_farm_market_trades t on t.listing_id = l.reference_id
  where l.event_type = 'farm_market_buy' and l.delta = -0.01
    and l.telegram_user_id = t.buyer_user_id
    and t.item_id in ('sunflower', 'potato') and t.quantity = 1 and t.total_price = 0.01
    and t.seller_user_id between v_base + 1 and v_base + 23
    and mod(t.seller_user_id - v_base, 2) = 1
    and t.buyer_user_id = t.seller_user_id + 1;

  select count(*) into v_seller_credits
  from public.novara_farm_token_ledger l
  join public.novara_farm_market_trades t on t.listing_id = l.reference_id
  where l.event_type = 'farm_market_sale' and l.delta = 0.01
    and l.telegram_user_id = t.seller_user_id
    and t.item_id in ('sunflower', 'potato') and t.quantity = 1 and t.total_price = 0.01
    and t.seller_user_id between v_base + 1 and v_base + 23
    and mod(t.seller_user_id - v_base, 2) = 1
    and t.buyer_user_id = t.seller_user_id + 1;

  select count(*) into v_funding_rows
  from public.novara_wallet_balance_adjustments a
  where a.telegram_user_id between v_base + 2 and v_base + 24
    and mod(a.telegram_user_id - v_base, 2) = 0
    and a.adjustment_key like 'NOVARA_STAGING_MARKET_BUY_' || p_run_id::text || '_%'
    and a.amount = 10.00;

  select count(*) into v_core_ledger_rows
  from public.novara_token_ledger l
  where l.beneficiary_user_id between v_base + 1 and v_base + 25
     or l.source_telegram_user_id between v_base + 1 and v_base + 25;

  if v_trades <> 12 or v_buyer_debits <> 12 or v_seller_credits <> 12
     or v_funding_rows <> 12 or v_core_ledger_rows <> 0 then
    raise exception 'Staging market settlement verification failed: trades %, buyer debits %, seller credits %, funding rows %, core token ledger rows %.',
      v_trades, v_buyer_debits, v_seller_credits, v_funding_rows, v_core_ledger_rows;
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true, 'runId', p_run_id, 'marketTrades', v_trades,
    'buyerDebits', v_buyer_debits, 'sellerCredits', v_seller_credits,
    'temporaryFundingRows', v_funding_rows, 'coreTokenLedgerRows', v_core_ledger_rows,
    'scope', 'NOVARA-STAGING disposable identities only'
  );
end;
$function$;

alter function public.novara_staging_market_loadtest_fund(bigint) owner to postgres;
alter function public.novara_staging_market_loadtest_verify(bigint) owner to postgres;
revoke all on function public.novara_staging_market_loadtest_fund(bigint) from public, anon, authenticated;
revoke all on function public.novara_staging_market_loadtest_verify(bigint) from public, anon, authenticated;
grant execute on function public.novara_staging_market_loadtest_fund(bigint) to service_role;
grant execute on function public.novara_staging_market_loadtest_verify(bigint) to service_role;

commit;
