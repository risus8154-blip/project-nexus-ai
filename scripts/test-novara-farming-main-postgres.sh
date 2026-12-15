#!/usr/bin/env bash
set -euo pipefail

schema_file="supabase/bootstrap/novara_staging_schema.sql"
seed_file="supabase/bootstrap/novara_runtime_seed.sql"
wallet_migration="supabase/changes/20261215_remove_retired_multiplayer_objects.sql"
chore_migration="supabase/changes/20261215_novara_farm_chore_claim_idempotency.sql"
daily_reward_migration="supabase/changes/20261215_novara_farm_daily_reward_idempotency.sql"
market_migration="supabase/changes/20261215_novara_farm_market_concurrency.sql"
delivery_migration="supabase/changes/20261215_novara_farm_delivery_action_idempotency.sql"
action_guard_migration="supabase/changes/20261215_novara_farm_action_uuid_guard.sql"
for file in "$schema_file" "$seed_file" "$wallet_migration" "$chore_migration" "$daily_reward_migration" "$market_migration" "$delivery_migration" "$action_guard_migration"; do
  test -s "$file"
done

container_id="$(docker ps --filter 'ancestor=postgres:17' --format '{{.ID}}' | head -n 1)"
if [[ -z "$container_id" ]]; then
  echo "::error::Disposable PostgreSQL 17 service container was not found."
  exit 1
fi

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

cat > "$tmp_dir/roles.sql" <<'SQL'
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN BYPASSRLS; END IF;
END
$roles$;
DROP SCHEMA public CASCADE;
SQL

docker cp "$tmp_dir/roles.sql" "$container_id:/tmp/novara-roles.sql"
docker cp "$schema_file" "$container_id:/tmp/novara-schema.sql"
docker cp "$wallet_migration" "$container_id:/tmp/novara-wallet-reconcile.sql"
docker cp "$chore_migration" "$container_id:/tmp/novara-chore-idempotency.sql"
docker cp "$daily_reward_migration" "$container_id:/tmp/novara-daily-reward-idempotency.sql"
docker cp "$market_migration" "$container_id:/tmp/novara-market-concurrency.sql"
docker cp "$delivery_migration" "$container_id:/tmp/novara-delivery-idempotency.sql"
docker cp "$action_guard_migration" "$container_id:/tmp/novara-action-uuid-guard.sql"
docker cp "$seed_file" "$container_id:/tmp/novara-seed.sql"

docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-roles.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-schema.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-wallet-reconcile.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-chore-idempotency.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-daily-reward-idempotency.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-market-concurrency.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-delivery-idempotency.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-action-uuid-guard.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-seed.sql

cat > "$tmp_dir/wallet-assertions.sql" <<'SQL'
BEGIN;

DO $audit$
DECLARE
  v_farm_oid regprocedure := 'public.novara_farm_wallet_adjustment(bigint)'::regprocedure;
  v_neutral_oid regprocedure := 'public.novara_wallet_balance_adjustment(bigint)'::regprocedure;
  v_farm_def text;
  v_farm_config text[];
  v_neutral_config text[];
  v_chore_oid regprocedure := 'public.novara_farm_claim_chore(bigint,text,uuid)'::regprocedure;
  v_chore_def text;
  v_chore_config text[];
  v_daily_oid regprocedure := 'public.novara_farm_claim_daily_token_reward(bigint,uuid)'::regprocedure;
  v_daily_def text;
  v_daily_config text[];
  v_combined numeric;
  v_neutral numeric;
  v_chore_result jsonb;
  v_chore_retry jsonb;
  v_chore_conflict jsonb;
  v_market_oid regprocedure := 'public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure;
  v_market_def text;
  v_market_config text[];
  v_market_result jsonb;
  v_market_retry jsonb;
  v_market_conflict jsonb;
  v_market_balance_before numeric;
  v_market_balance_after numeric;
  v_market_listing uuid := '99000000-0000-4000-8000-000000000201';
  v_delivery_result jsonb;
  v_delivery_retry jsonb;
  v_delivery_second jsonb;
  v_delivery_conflict jsonb;
  v_delivery_oid regprocedure := 'public.novara_farm_claim_delivery(bigint,integer,uuid)'::regprocedure;
  v_delivery_def text;
  v_delivery_config text[];
  v_workshop_result jsonb;
  v_workshop_retry jsonb;
  v_breed_result jsonb;
  v_breed_retry jsonb;
  v_tool_result jsonb;
  v_tool_retry jsonb;
  v_market_list_result jsonb;
  v_market_cancel_result jsonb;
  v_market_cancel_retry jsonb;
  v_fishing_result jsonb;
  v_fishing_retry jsonb;
  v_fishing_conflict_blocked boolean := false;
  v_fishing_cast uuid := '99000000-0000-4000-8000-000000000a01';
  v_cook_result jsonb;
  v_cook_retry jsonb;
  v_cook_conflict_blocked boolean := false;
  v_fruit_crop text;
  v_fruit_season text;
  v_fruit_plant jsonb;
  v_fruit_plant_retry jsonb;
  v_fruit_water jsonb;
  v_fruit_harvest jsonb;
  v_fruit_harvest_retry jsonb;
  v_fruit_conflict_blocked boolean := false;
  v_animal_id uuid := '99000000-0000-4000-8000-000000000b01';
  v_animal_feed jsonb;
  v_animal_feed_retry jsonb;
  v_animal_collect jsonb;
  v_animal_collect_retry jsonb;
  v_animal_treat jsonb;
  v_animal_treat_retry jsonb;
  v_cancel_listing uuid;
  v_mother uuid := '99000000-0000-4000-8000-000000000301';
  v_father uuid := '99000000-0000-4000-8000-000000000302';
  v_test_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_guard_blocked boolean := false;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
     WHERE oid='public.novara_wallet_balance_adjustments'::regclass
       AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Neutral wallet adjustments table is missing or RLS is disabled';
  END IF;
  IF has_table_privilege('anon','public.novara_wallet_balance_adjustments','SELECT')
     OR has_table_privilege('authenticated','public.novara_wallet_balance_adjustments','SELECT')
     OR NOT has_table_privilege('service_role','public.novara_wallet_balance_adjustments','SELECT') THEN
    RAISE EXCEPTION 'Neutral wallet adjustment table ACLs are not service-role only';
  END IF;

  SELECT pg_get_functiondef(v_farm_oid),proconfig
    INTO v_farm_def,v_farm_config FROM pg_proc WHERE oid=v_farm_oid;
  SELECT pg_get_functiondef(v_chore_oid),proconfig
    INTO v_chore_def,v_chore_config FROM pg_proc WHERE oid=v_chore_oid;
  SELECT pg_get_functiondef(v_daily_oid),proconfig
    INTO v_daily_def,v_daily_config FROM pg_proc WHERE oid=v_daily_oid;
  SELECT pg_get_functiondef(v_market_oid),proconfig
    INTO v_market_def,v_market_config FROM pg_proc WHERE oid=v_market_oid;
  SELECT pg_get_functiondef(v_delivery_oid),proconfig
    INTO v_delivery_def,v_delivery_config FROM pg_proc WHERE oid=v_delivery_oid;
  SELECT proconfig INTO v_neutral_config FROM pg_proc WHERE oid=v_neutral_oid;
  IF NOT ('search_path=""'=ANY(COALESCE(v_farm_config,ARRAY[]::text[])))
     OR NOT ('search_path=""'=ANY(COALESCE(v_neutral_config,ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'Wallet SECURITY DEFINER RPCs must pin empty search_path';
  END IF;
  IF NOT ('search_path=""'=ANY(COALESCE(v_chore_config,ARRAY[]::text[])))
     OR position('duplicate' in v_chore_def)=0
     OR position('action_id_conflict' in v_chore_def)=0
     OR position('hashtextextended(p_action_id::text, 0)' in v_chore_def)=0 THEN
    RAISE EXCEPTION 'Farming chore claim must use empty search_path and return idempotent duplicate/conflict outcomes';
  END IF;
  IF NOT ('search_path=""'=ANY(COALESCE(v_daily_config,ARRAY[]::text[])))
     OR position('duplicate' in v_daily_def)=0
     OR position('action_id_conflict' in v_daily_def)=0
     OR position('on conflict(action_id) do nothing' in lower(v_daily_def))=0 THEN
    RAISE EXCEPTION 'Daily reward claim must return exact retry result and reject cross-account action ID reuse';
  END IF;
  IF NOT ('search_path=""'=ANY(COALESCE(v_market_config,ARRAY[]::text[])))
     OR position('hashtextextended(p_action_id::text, 0)' in v_market_def)=0
     OR position('action_id_conflict' in v_market_def)=0
     OR position('select seller_user_id into v_seller_user_id' in lower(v_market_def))=0
     OR position('least(p_telegram_user_id,v_seller_user_id)' in lower(v_market_def))=0
     OR position('greatest(p_telegram_user_id,v_seller_user_id)' in lower(v_market_def))=0
     OR position('least(p_telegram_user_id,v_seller_user_id)' in lower(v_market_def)) >=
        position('where id=p_listing_id and status=''active'' and expires_at>now() for update' in lower(v_market_def)) THEN
    RAISE EXCEPTION 'Marketplace RPC must pin search_path, serialize action IDs and lock buyer/seller pair before listing row';
  END IF;
  IF NOT ('search_path=""'=ANY(COALESCE(v_delivery_config,ARRAY[]::text[])))
     OR position('hashtextextended(p_action_id::text, 0)' in v_delivery_def)=0
     OR position('action_id_conflict' in v_delivery_def)=0 THEN
    RAISE EXCEPTION 'Delivery claim must pin search_path and serialize cross-account action UUID reuse';
  END IF;
  IF has_function_privilege('anon',v_daily_oid,'EXECUTE')
     OR has_function_privilege('authenticated',v_daily_oid,'EXECUTE')
     OR NOT has_function_privilege('service_role',v_daily_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'Daily reward claim execution grants must be service-role only';
  END IF;
  IF has_function_privilege('anon',v_chore_oid,'EXECUTE')
     OR has_function_privilege('authenticated',v_chore_oid,'EXECUTE')
     OR NOT has_function_privilege('service_role',v_chore_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'Farming chore claim execution grants must be service-role only';
  END IF;
  IF has_function_privilege('anon',v_farm_oid,'EXECUTE')
     OR has_function_privilege('authenticated',v_farm_oid,'EXECUTE')
     OR NOT has_function_privilege('service_role',v_farm_oid,'EXECUTE')
     OR has_function_privilege('anon',v_neutral_oid,'EXECUTE')
     OR has_function_privilege('authenticated',v_neutral_oid,'EXECUTE')
     OR NOT has_function_privilege('service_role',v_neutral_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'Wallet RPC execution grants must be service-role only';
  END IF;
  IF position('novara_wallet_balance_adjustment' in v_farm_def)=0
     OR position('novara_farm_token_ledger' in v_farm_def)=0 THEN
    RAISE EXCEPTION 'Farming wallet adjustment must combine farm ledger and neutral adjustment';
  END IF;

  -- Synthetic fixture is transactional and is rolled back below.
  INSERT INTO public.novara_players(telegram_user_id,status)
  VALUES (990000000001,'active');
  INSERT INTO public.novara_wallet_balance_adjustments
    (telegram_user_id,adjustment_key,amount)
  VALUES (990000000001,'wallet_reconciliation_test',7);
  INSERT INTO public.novara_farm_token_ledger
    (telegram_user_id,delta,event_type,idempotency_key)
  VALUES (990000000001,-3,'farm_market_sale','99000000-0000-4000-8000-000000000001'::uuid);

  SELECT public.novara_wallet_balance_adjustment(990000000001),
         public.novara_farm_wallet_adjustment(990000000001)
    INTO v_neutral,v_combined;
  IF v_neutral<>7 OR v_combined<>4 THEN
    RAISE EXCEPTION 'Wallet aggregation mismatch: neutral %, Farming aggregate %',v_neutral,v_combined;
  END IF;

  -- Runtime exercise: first chore claim awards XP once, exact retry returns
  -- the committed result, and another account reusing the UUID gets a conflict.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000002,'Chore Test One',18,clock_timestamp()),
         (990000000003,'Chore Test Two',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000002),(990000000003);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000002),(990000000003);
  INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  VALUES ('99000000-0000-4000-8000-000000000101',990000000002,'plant','{}'::jsonb),
         ('99000000-0000-4000-8000-000000000102',990000000003,'plant','{}'::jsonb);
  -- One global UUID namespace spans the general and fishing action tables.
  BEGIN
    INSERT INTO public.novara_farm_fishing_actions(action_id,telegram_user_id,response)
    VALUES ('99000000-0000-4000-8000-000000000101',990000000003,'{}'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_guard_blocked := SQLERRM = 'action_id_conflict';
  END;
  IF NOT v_guard_blocked THEN
    RAISE EXCEPTION 'Cross-table Farming action UUID reuse was not rejected by the global guard';
  END IF;
  v_guard_blocked := false;
  INSERT INTO public.novara_farm_fishing_actions(action_id,telegram_user_id,response)
  VALUES ('99000000-0000-4000-8000-000000000103',990000000003,'{}'::jsonb);
  BEGIN
    INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    VALUES ('99000000-0000-4000-8000-000000000103',990000000002,'cross_table_reuse','{}'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_guard_blocked := SQLERRM = 'action_id_conflict';
  END;
  IF NOT v_guard_blocked THEN
    RAISE EXCEPTION 'Reverse cross-table Farming action UUID reuse was not rejected';
  END IF;
  v_guard_blocked := false;
  INSERT INTO public.novara_farm_cook_actions(action_id,telegram_user_id,response)
  VALUES ('99000000-0000-4000-8000-000000000104',990000000003,'{}'::jsonb);
  BEGIN
    INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    VALUES ('99000000-0000-4000-8000-000000000104',990000000002,'cook_uuid_reuse','{}'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_guard_blocked := SQLERRM = 'action_id_conflict';
  END;
  IF NOT v_guard_blocked THEN
    RAISE EXCEPTION 'Cooking-to-general Farming action UUID reuse was not rejected';
  END IF;

  v_guard_blocked := false;
  INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  VALUES ('99000000-0000-4000-8000-000000000105',990000000002,'general_to_cook','{}'::jsonb);
  BEGIN
    INSERT INTO public.novara_farm_cook_actions(action_id,telegram_user_id,response)
    VALUES ('99000000-0000-4000-8000-000000000105',990000000003,'{}'::jsonb);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_guard_blocked := SQLERRM = 'action_id_conflict';
  END;
  IF NOT v_guard_blocked THEN
    RAISE EXCEPTION 'General-to-cooking Farming action UUID reuse was not rejected';
  END IF;

  v_chore_result:=public.novara_farm_claim_chore(990000000002,'plant','99000000-0000-4000-8000-000000000099');
  v_chore_retry:=public.novara_farm_claim_chore(990000000002,'plant','99000000-0000-4000-8000-000000000099');
  v_chore_conflict:=public.novara_farm_claim_chore(990000000003,'plant','99000000-0000-4000-8000-000000000099');
  IF v_chore_result->>'ok' IS DISTINCT FROM 'true' OR v_chore_result->>'xpReward' IS DISTINCT FROM '1'
     OR v_chore_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR v_chore_retry->>'xpReward' IS DISTINCT FROM '1'
     OR v_chore_conflict->>'code' IS DISTINCT FROM 'action_id_conflict' THEN
    RAISE EXCEPTION 'Chore claim idempotency runtime test failed: first %, retry %, cross-account %',
      v_chore_result,v_chore_retry,v_chore_conflict;
  END IF;
  IF (SELECT xp_awarded FROM public.novara_farm_xp_daily WHERE telegram_user_id=990000000002 AND xp_day=(clock_timestamp() at time zone 'UTC')::date)<>1
     OR EXISTS (SELECT 1 FROM public.novara_farm_xp_daily WHERE telegram_user_id=990000000003 AND xp_awarded>0) THEN
    RAISE EXCEPTION 'Chore retry/cross-account test awarded XP more than once';
  END IF;

  -- Marketplace purchase: debit, inventory credit, seller credit and trade
  -- are atomic; retry is exact-once and action UUID reuse across accounts conflicts.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000004,'Market Seller',18,clock_timestamp()),
         (990000000005,'Market Buyer',18,clock_timestamp()),
         (990000000006,'Market Other',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000004),(990000000005),(990000000006);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000004),(990000000005),(990000000006);
  INSERT INTO public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
  VALUES (990000000005,100,'farm_market_sale','99000000-0000-4000-8000-000000000211'),
         (990000000006,100,'farm_market_sale','99000000-0000-4000-8000-000000000212');
  INSERT INTO public.novara_farm_market_listings(id,seller_user_id,item_id,quantity,price_each)
  VALUES (v_market_listing,990000000004,'tomato',3,2);
  SELECT coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(990000000005)
    INTO v_market_balance_before FROM public.novara_token_ledger WHERE beneficiary_user_id=990000000005;
  v_market_result:=public.novara_farm_market_action(
    990000000005,'buy','99000000-0000-4000-8000-000000000221',v_market_listing);
  v_market_retry:=public.novara_farm_market_action(
    990000000005,'buy','99000000-0000-4000-8000-000000000221',v_market_listing);
  v_market_conflict:=public.novara_farm_market_action(
    990000000006,'buy','99000000-0000-4000-8000-000000000221',v_market_listing);
  SELECT coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(990000000005)
    INTO v_market_balance_after FROM public.novara_token_ledger WHERE beneficiary_user_id=990000000005;
  IF v_market_result->>'ok' IS DISTINCT FROM 'true'
     OR v_market_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR v_market_conflict->>'code' IS DISTINCT FROM 'action_id_conflict'
     OR v_market_balance_before-v_market_balance_after IS DISTINCT FROM 6::numeric
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000005 AND item_id='tomato') IS DISTINCT FROM 3
     OR (SELECT status FROM public.novara_farm_market_listings WHERE id=v_market_listing) IS DISTINCT FROM 'sold'
     OR (SELECT count(*) FROM public.novara_farm_market_trades WHERE listing_id=v_market_listing)<>1
     OR (SELECT coalesce(sum(delta),0) FROM public.novara_farm_token_ledger WHERE telegram_user_id=990000000004 AND event_type='farm_market_sale' AND reference_id=v_market_listing) IS DISTINCT FROM 6::numeric THEN
    RAISE EXCEPTION 'Marketplace exact-once transaction failed: first %, retry %, conflict %, before %, after %',
      v_market_result,v_market_retry,v_market_conflict,v_market_balance_before,v_market_balance_after;
  END IF;

  -- Delivery claim: consume exactly one item, award XP once, and reject a new
  -- action ID after the same delivery has already been completed.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000007,'Delivery Test',18,clock_timestamp()),
         (990000000008,'Workshop Test',18,clock_timestamp()),
         (990000000009,'Breeding Test',18,clock_timestamp()),
         (990000000010,'Market Escrow Test',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000007),(990000000008),(990000000009),(990000000010);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000007),(990000000008),(990000000009),(990000000010);
  INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  VALUES (990000000007,'sunflower',1),
         (990000000008,'wood',3),
         (990000000010,'tomato',5);
  INSERT INTO public.novara_farm_daily_deliveries
    (telegram_user_id,task_day,order_no,item_id,quantity,xp_reward)
  VALUES (990000000007,v_test_day,1,'sunflower',1,1);
  v_delivery_result:=public.novara_farm_claim_delivery(
    990000000007,1,'99000000-0000-4000-8000-000000000401');
  v_delivery_retry:=public.novara_farm_claim_delivery(
    990000000007,1,'99000000-0000-4000-8000-000000000401');
  v_delivery_second:=public.novara_farm_claim_delivery(
    990000000007,1,'99000000-0000-4000-8000-000000000402');
  v_delivery_conflict:=public.novara_farm_claim_delivery(
    990000000008,1,'99000000-0000-4000-8000-000000000401');
  IF v_delivery_result->>'ok' IS DISTINCT FROM 'true'
     OR v_delivery_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR v_delivery_second->>'code' IS DISTINCT FROM 'delivery_already_claimed'
     OR v_delivery_conflict->>'code' IS DISTINCT FROM 'action_id_conflict'
     OR EXISTS (SELECT 1 FROM public.novara_farm_inventory WHERE telegram_user_id=990000000007 AND item_id='sunflower' AND quantity>0)
     OR (SELECT xp_awarded FROM public.novara_farm_xp_daily WHERE telegram_user_id=990000000007 AND xp_day=v_test_day) IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Delivery exact-once claim failed: first %, retry %, second action %',
      v_delivery_result,v_delivery_retry,v_delivery_second;
  END IF;

  -- Workshop craft: ingredient debit/output credit and duplicate retry are atomic.
  v_workshop_result:=public.novara_farm_workshop_action(
    990000000008,'craft','plank',1,'99000000-0000-4000-8000-000000000501');
  v_workshop_retry:=public.novara_farm_workshop_action(
    990000000008,'craft','plank',1,'99000000-0000-4000-8000-000000000501');
  IF v_workshop_result->>'ok' IS DISTINCT FROM 'true'
     OR v_workshop_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000008 AND item_id='wood') IS DISTINCT FROM 0
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000008 AND item_id='plank') IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Workshop craft exact-once test failed: first %, retry %',v_workshop_result,v_workshop_retry;
  END IF;

  -- Breeding: two mature compatible animals create one offspring and debit 50 once.
  INSERT INTO public.novara_farm_barns(telegram_user_id,level) VALUES (990000000009,1);
  INSERT INTO public.novara_farm_animals(id,telegram_user_id,animal_type,sex,mature_at)
  VALUES (v_mother,990000000009,'chicken','female',clock_timestamp()-interval '1 day'),
         (v_father,990000000009,'chicken','male',clock_timestamp()-interval '1 day');
  INSERT INTO public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
  VALUES (990000000009,100,'farm_market_sale','99000000-0000-4000-8000-000000000601');
  v_breed_result:=public.novara_farm_breed_animals(
    990000000009,v_mother,v_father,'99000000-0000-4000-8000-000000000602');
  v_breed_retry:=public.novara_farm_breed_animals(
    990000000009,v_mother,v_father,'99000000-0000-4000-8000-000000000602');
  IF v_breed_result->>'ok' IS DISTINCT FROM 'true'
     OR v_breed_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT count(*) FROM public.novara_farm_animals WHERE telegram_user_id=990000000009)<>3
     OR (SELECT coalesce(sum(delta),0) FROM public.novara_farm_token_ledger WHERE telegram_user_id=990000000009 AND event_type='farm_animal_breeding') IS DISTINCT FROM -50::numeric THEN
    RAISE EXCEPTION 'Animal breeding exact-once test failed: first %, retry %',v_breed_result,v_breed_retry;
  END IF;

  -- Paid workshop tool purchase: aggregate wallet is debited once on retry.
  INSERT INTO public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
  VALUES (990000000008,100,'farm_market_sale','99000000-0000-4000-8000-000000000801');
  v_tool_result:=public.novara_farm_workshop_action(
    990000000008,'buy_tool','axe',1,'99000000-0000-4000-8000-000000000802');
  v_tool_retry:=public.novara_farm_workshop_action(
    990000000008,'buy_tool','axe',1,'99000000-0000-4000-8000-000000000802');
  IF v_tool_result->>'ok' IS DISTINCT FROM 'true'
     OR v_tool_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT durability FROM public.novara_farm_tools WHERE telegram_user_id=990000000008 AND tool_id='axe') IS DISTINCT FROM 20
     OR (SELECT coalesce(sum(delta),0) FROM public.novara_farm_token_ledger WHERE telegram_user_id=990000000008 AND event_type='farm_tool_purchase') IS DISTINCT FROM -10::numeric THEN
    RAISE EXCEPTION 'Workshop wallet purchase exact-once test failed: first %, retry %',v_tool_result,v_tool_retry;
  END IF;

  -- Market listing escrow: list removes stock, cancellation restores it exactly once.
  v_market_list_result:=public.novara_farm_market_action(
    990000000010,'list','99000000-0000-4000-8000-000000000901',NULL,'tomato',2,3);
  SELECT id INTO v_cancel_listing FROM public.novara_farm_market_listings
   WHERE seller_user_id=990000000010 AND status='active';
  v_market_cancel_result:=public.novara_farm_market_action(
    990000000010,'cancel','99000000-0000-4000-8000-000000000902',v_cancel_listing);
  v_market_cancel_retry:=public.novara_farm_market_action(
    990000000010,'cancel','99000000-0000-4000-8000-000000000902',v_cancel_listing);
  IF v_market_list_result->>'ok' IS DISTINCT FROM 'true'
     OR v_market_cancel_result->>'ok' IS DISTINCT FROM 'true'
     OR v_market_cancel_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000010 AND item_id='tomato') IS DISTINCT FROM 5
     OR (SELECT status FROM public.novara_farm_market_listings WHERE id=v_cancel_listing) IS DISTINCT FROM 'cancelled' THEN
    RAISE EXCEPTION 'Marketplace listing escrow/cancel exact-once test failed: list %, cancel %, retry %',
      v_market_list_result,v_market_cancel_result,v_market_cancel_retry;
  END IF;


  -- Fishing reel: deterministic caught cast, exact retry, and global UUID
  -- collision must roll back the cast status and fish inventory credit.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000014,'Fishing Test',18,clock_timestamp()),
         (990000000015,'Cooking Test',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000014),(990000000015);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000014),(990000000015);
  INSERT INTO public.novara_farm_fishing_gear(telegram_user_id,rod_durability)
  VALUES (990000000014,30);
  INSERT INTO public.novara_farm_fishing_casts
    (id,telegram_user_id,habitat,fish_id,bite_at,expires_at,status)
  VALUES (v_fishing_cast,990000000014,'pond','silver_minnow',
          clock_timestamp()-interval '2 seconds',
          clock_timestamp()+interval '1 minute','pending');
  v_fishing_result:=public.novara_farm_fishing_action(
    990000000014,'reel','pond',NULL,v_fishing_cast,
    '99000000-0000-4000-8000-000000000a02');
  v_fishing_retry:=public.novara_farm_fishing_action(
    990000000014,'reel','pond',NULL,v_fishing_cast,
    '99000000-0000-4000-8000-000000000a02');
  IF v_fishing_result->>'ok' IS DISTINCT FROM 'true'
     OR v_fishing_result->>'fishId' IS DISTINCT FROM 'silver_minnow'
     OR v_fishing_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT status FROM public.novara_farm_fishing_casts WHERE id=v_fishing_cast) IS DISTINCT FROM 'caught'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000014 AND item_id='silver_minnow') IS DISTINCT FROM 1
     OR (SELECT count(*) FROM public.novara_farm_fishing_actions WHERE telegram_user_id=990000000014)<>1 THEN
    RAISE EXCEPTION 'Fishing reel exact-once test failed: first %, retry %',v_fishing_result,v_fishing_retry;
  END IF;

  INSERT INTO public.novara_farm_fishing_casts
    (id,telegram_user_id,habitat,fish_id,bite_at,expires_at,status)
  VALUES ('99000000-0000-4000-8000-000000000a03',990000000014,'river','reed_carp',
          clock_timestamp()-interval '2 seconds',
          clock_timestamp()+interval '1 minute','pending');
  INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  VALUES ('99000000-0000-4000-8000-000000000a04',990000000014,'reserved_uuid','{}'::jsonb);
  BEGIN
    PERFORM public.novara_farm_fishing_action(
      990000000014,'reel','river',NULL,'99000000-0000-4000-8000-000000000a03',
      '99000000-0000-4000-8000-000000000a04');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_fishing_conflict_blocked := SQLERRM='action_id_conflict';
  END;
  IF NOT v_fishing_conflict_blocked
     OR (SELECT status FROM public.novara_farm_fishing_casts WHERE id='99000000-0000-4000-8000-000000000a03') IS DISTINCT FROM 'pending'
     OR EXISTS (SELECT 1 FROM public.novara_farm_inventory WHERE telegram_user_id=990000000014 AND item_id='reed_carp') THEN
    RAISE EXCEPTION 'Fishing cross-table UUID collision did not roll back all catch mutations';
  END IF;

  -- Cooking: ingredient debit and output credit are exact-once; a UUID
  -- collision against the general action table must roll the whole cook back.
  UPDATE public.novara_farms SET xp=100000 WHERE telegram_user_id=990000000015;
  INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  VALUES (990000000015,'potato',4),
         (990000000015,'carrot',2),
         (990000000015,'tomato',2);
  v_cook_result:=public.novara_farm_cook(
    990000000015,'vegetable_stew',2,'99000000-0000-4000-8000-000000000a05');
  v_cook_retry:=public.novara_farm_cook(
    990000000015,'vegetable_stew',2,'99000000-0000-4000-8000-000000000a05');
  IF v_cook_result->>'ok' IS DISTINCT FROM 'true'
     OR v_cook_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id='vegetable_stew') IS DISTINCT FROM 2
     OR EXISTS (SELECT 1 FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id IN ('potato','carrot','tomato') AND quantity>0)
     OR (SELECT count(*) FROM public.novara_farm_cook_actions WHERE telegram_user_id=990000000015)<>1 THEN
    RAISE EXCEPTION 'Cooking exact-once test failed: first %, retry %',v_cook_result,v_cook_retry;
  END IF;

  INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  VALUES (990000000015,'potato',4),
         (990000000015,'carrot',2),
         (990000000015,'tomato',2);
  INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  VALUES ('99000000-0000-4000-8000-000000000a06',990000000015,'reserved_cook_uuid','{}'::jsonb);
  BEGIN
    PERFORM public.novara_farm_cook(
      990000000015,'vegetable_stew',2,'99000000-0000-4000-8000-000000000a06');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_cook_conflict_blocked := SQLERRM='action_id_conflict';
  END;
  IF NOT v_cook_conflict_blocked
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id='potato') IS DISTINCT FROM 4
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id='carrot') IS DISTINCT FROM 2
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id='tomato') IS DISTINCT FROM 2
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000015 AND item_id='vegetable_stew') IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Cooking cross-table UUID collision did not roll back ingredients/output';
  END IF;


  -- Fruit progression: use a fruit currently in season, consume one seed to
  -- plant, water once, then harvest exactly once. Force the ready timestamp in
  -- the disposable fixture so the test does not wait for real growth time.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000016,'Fruit Test',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000016);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000016);
  UPDATE public.novara_farms SET xp=100000 WHERE telegram_user_id=990000000016;
  SELECT public.novara_farm_get_season(clock_timestamp())->>'name'
    INTO v_fruit_season;
  SELECT crop_id INTO v_fruit_crop
    FROM unnest(ARRAY['tomato','lemon','blueberry','orange','apple','banana']) AS crops(crop_id)
   WHERE v_fruit_season=ANY(public.novara_farm_crop_seasons(crop_id))
   ORDER BY crop_id LIMIT 1;
  IF v_fruit_crop IS NULL THEN
    RAISE EXCEPTION 'No in-season fruit crop available for transaction test (season %)',v_fruit_season;
  END IF;
  UPDATE public.novara_farm_fruit_timing_config
     SET first_harvest_seconds=3600,regrowth_seconds=3600,active=true
   WHERE crop_id=v_fruit_crop;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fruit timing config missing for selected in-season crop %',v_fruit_crop;
  END IF;
  INSERT INTO public.novara_farm_seeds(telegram_user_id,item_id,quantity)
  VALUES (990000000016,v_fruit_crop,2);
  v_fruit_plant:=public.novara_farm_fruit_action(
    990000000016,'plant',0,v_fruit_crop,'99000000-0000-4000-8000-000000000b02');
  v_fruit_plant_retry:=public.novara_farm_fruit_action(
    990000000016,'plant',0,v_fruit_crop,'99000000-0000-4000-8000-000000000b02');
  IF v_fruit_plant->>'ok' IS DISTINCT FROM 'true'
     OR v_fruit_plant_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_seeds WHERE telegram_user_id=990000000016 AND item_id=v_fruit_crop) IS DISTINCT FROM 1
     OR (SELECT crop_id FROM public.novara_farm_fruit_plots WHERE telegram_user_id=990000000016 AND plot_index=0) IS DISTINCT FROM v_fruit_crop THEN
    RAISE EXCEPTION 'Fruit planting exact-once test failed: first %, retry %',v_fruit_plant,v_fruit_plant_retry;
  END IF;
  v_fruit_water:=public.novara_farm_fruit_action(
    990000000016,'water',0,NULL,'99000000-0000-4000-8000-000000000b03');
  UPDATE public.novara_farm_fruit_plots
     SET next_harvest_at=clock_timestamp()-interval '1 second',
         harvests_remaining=1
   WHERE telegram_user_id=990000000016 AND plot_index=0;
  v_fruit_harvest:=public.novara_farm_fruit_action(
    990000000016,'harvest',0,NULL,'99000000-0000-4000-8000-000000000b04');
  v_fruit_harvest_retry:=public.novara_farm_fruit_action(
    990000000016,'harvest',0,NULL,'99000000-0000-4000-8000-000000000b04');
  IF v_fruit_water->>'ok' IS DISTINCT FROM 'true'
     OR v_fruit_harvest->>'ok' IS DISTINCT FROM 'true'
     OR v_fruit_harvest_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000016 AND item_id=v_fruit_crop) IS DISTINCT FROM 1
     OR (SELECT crop_id FROM public.novara_farm_fruit_plots WHERE telegram_user_id=990000000016 AND plot_index=0) IS NOT NULL THEN
    RAISE EXCEPTION 'Fruit watering/harvest exact-once test failed: water %, harvest %, retry %',
      v_fruit_water,v_fruit_harvest,v_fruit_harvest_retry;
  END IF;
  INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  VALUES ('99000000-0000-4000-8000-000000000b05',990000000014,'reserved_fruit_uuid','{}'::jsonb);
  BEGIN
    PERFORM public.novara_farm_fruit_action(
      990000000016,'plant',1,v_fruit_crop,'99000000-0000-4000-8000-000000000b05');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_fruit_conflict_blocked := SQLERRM='action_id_conflict';
  END;
  IF NOT v_fruit_conflict_blocked
     OR (SELECT quantity FROM public.novara_farm_seeds WHERE telegram_user_id=990000000016 AND item_id=v_fruit_crop) IS DISTINCT FROM 1
     OR (SELECT crop_id FROM public.novara_farm_fruit_plots WHERE telegram_user_id=990000000016 AND plot_index=1) IS NOT NULL THEN
    RAISE EXCEPTION 'Fruit cross-table UUID collision did not roll back seed debit/planting';
  END IF;

  -- Animal lifecycle: feed consumes feed once, collect credits one product,
  -- and treatment consumes one vet supply plus NOVARA once.
  INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
  VALUES (990000000017,'Animal Lifecycle Test',18,clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
  VALUES (990000000017);
  INSERT INTO public.novara_farms(telegram_user_id)
  VALUES (990000000017);
  INSERT INTO public.novara_farm_barns(telegram_user_id,level)
  VALUES (990000000017,1);
  INSERT INTO public.novara_farm_animals
    (id,telegram_user_id,animal_type,sex,mature_at,last_health_check_on)
  VALUES (v_animal_id,990000000017,'chicken','female',
          clock_timestamp()-interval '2 days',
          (clock_timestamp() at time zone 'UTC')::date);
  INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  VALUES (990000000017,'animal_feed',1),
         (990000000017,'fiber',1);
  INSERT INTO public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
  VALUES (990000000017,100,'farm_market_sale','99000000-0000-4000-8000-000000000b06');
  v_animal_feed:=public.novara_farm_animal_action(
    990000000017,'feed','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b07');
  v_animal_feed_retry:=public.novara_farm_animal_action(
    990000000017,'feed','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b07');
  IF v_animal_feed->>'ok' IS DISTINCT FROM 'true'
     OR v_animal_feed_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000017 AND item_id='animal_feed') IS DISTINCT FROM 0
     OR (SELECT last_fed_at FROM public.novara_farm_animals WHERE id=v_animal_id) IS NULL THEN
    RAISE EXCEPTION 'Animal feed exact-once test failed: first %, retry %',v_animal_feed,v_animal_feed_retry;
  END IF;
  UPDATE public.novara_farm_animals
     SET last_fed_at=clock_timestamp()-interval '2 days',
         product_ready_at=clock_timestamp()-interval '1 day',
         disease_code=NULL,
         last_health_check_on=(clock_timestamp() at time zone 'UTC')::date
   WHERE id=v_animal_id;
  v_animal_collect:=public.novara_farm_animal_action(
    990000000017,'collect','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b08');
  v_animal_collect_retry:=public.novara_farm_animal_action(
    990000000017,'collect','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b08');
  IF v_animal_collect->>'ok' IS DISTINCT FROM 'true'
     OR v_animal_collect_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000017 AND item_id='egg') IS DISTINCT FROM 1
     OR (SELECT product_ready_at FROM public.novara_farm_animals WHERE id=v_animal_id) IS NOT NULL THEN
    RAISE EXCEPTION 'Animal collection exact-once test failed: first %, retry %',v_animal_collect,v_animal_collect_retry;
  END IF;
  UPDATE public.novara_farm_animals
     SET disease_code='seasonal_fever',
         disease_started_at=clock_timestamp(),
         last_health_check_on=(clock_timestamp() at time zone 'UTC')::date
   WHERE id=v_animal_id;
  v_animal_treat:=public.novara_farm_animal_action(
    990000000017,'treat','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b09');
  v_animal_treat_retry:=public.novara_farm_animal_action(
    990000000017,'treat','chicken',v_animal_id,'99000000-0000-4000-8000-000000000b09');
  IF v_animal_treat->>'ok' IS DISTINCT FROM 'true'
     OR v_animal_treat_retry->>'duplicate' IS DISTINCT FROM 'true'
     OR (SELECT disease_code FROM public.novara_farm_animals WHERE id=v_animal_id) IS NOT NULL
     OR (SELECT quantity FROM public.novara_farm_inventory WHERE telegram_user_id=990000000017 AND item_id='fiber') IS DISTINCT FROM 0
     OR (SELECT coalesce(sum(delta),0) FROM public.novara_farm_token_ledger WHERE telegram_user_id=990000000017 AND event_type='farm_vet_treatment') IS DISTINCT FROM -50::numeric THEN
    RAISE EXCEPTION 'Animal treatment exact-once test failed: first %, retry %',v_animal_treat,v_animal_treat_retry;
  END IF;

  RAISE NOTICE 'PASS: wallet, chore, market, delivery, workshop, breeding, fishing, cooking, fruit and animal lifecycle transaction tests passed.';
END
$audit$;

ROLLBACK;

DO $final$
BEGIN
  IF EXISTS (SELECT 1 FROM public.novara_players WHERE telegram_user_id=990000000001)
     OR EXISTS (SELECT 1 FROM public.novara_wallet_balance_adjustments WHERE telegram_user_id=990000000001)
     OR EXISTS (SELECT 1 FROM public.novara_farm_token_ledger WHERE telegram_user_id=990000000001) THEN
    RAISE EXCEPTION 'Synthetic wallet fixture was not rolled back';
  END IF;
  IF EXISTS (SELECT 1 FROM public.novara_farm_daily_reward_schedules)
     OR EXISTS (SELECT 1 FROM public.novara_farm_daily_sale_cap_config)
     OR EXISTS (SELECT 1 FROM public.novara_farm_land_economy_config) THEN
    RAISE EXCEPTION 'Daily rewards, sale caps and land pricing must remain inactive/empty';
  END IF;
  RAISE NOTICE 'PASS: disposable wallet fixture rolled back; Farming reward and land config remains empty.';
END
$final$;
SQL

docker cp "$tmp_dir/wallet-assertions.sql" "$container_id:/tmp/novara-wallet-assertions.sql"

docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-wallet-assertions.sql

# Exercise two real, overlapping buyer transactions against the same listing.
cat > "$tmp_dir/market-concurrency-setup.sql" <<'SQL'
BEGIN;
INSERT INTO public.novara_players(telegram_user_id,display_name,declared_age_years,age_attested_at)
VALUES (990000000011,'Race Seller',18,clock_timestamp()),
       (990000000012,'Race Buyer A',18,clock_timestamp()),
       (990000000013,'Race Buyer B',18,clock_timestamp());
INSERT INTO public.novara_telegram_account_bindings(telegram_user_id)
VALUES (990000000011),(990000000012),(990000000013);
INSERT INTO public.novara_farms(telegram_user_id)
VALUES (990000000011),(990000000012),(990000000013);
INSERT INTO public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
VALUES (990000000012,100,'farm_market_sale','99000000-0000-4000-8000-000000000701'),
       (990000000013,100,'farm_market_sale','99000000-0000-4000-8000-000000000702');
INSERT INTO public.novara_farm_market_listings(id,seller_user_id,item_id,quantity,price_each)
VALUES ('99000000-0000-4000-8000-000000000703',990000000011,'tomato',3,2);
COMMIT;
SQL
docker cp "$tmp_dir/market-concurrency-setup.sql" "$container_id:/tmp/novara-market-concurrency-setup.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-market-concurrency-setup.sql

docker exec "$container_id" psql -U postgres -d postgres -X -At -v ON_ERROR_STOP=1 -c \
  "SELECT public.novara_farm_market_action(990000000012,'buy','99000000-0000-4000-8000-000000000711','99000000-0000-4000-8000-000000000703')::text" \
  > "$tmp_dir/market-buyer-a.out" &
buyer_a_pid=$!
docker exec "$container_id" psql -U postgres -d postgres -X -At -v ON_ERROR_STOP=1 -c \
  "SELECT public.novara_farm_market_action(990000000013,'buy','99000000-0000-4000-8000-000000000712','99000000-0000-4000-8000-000000000703')::text" \
  > "$tmp_dir/market-buyer-b.out" &
buyer_b_pid=$!
wait "$buyer_a_pid"
wait "$buyer_b_pid"

if grep -q '"ok": true' "$tmp_dir/market-buyer-a.out" && grep -q '"ok": true' "$tmp_dir/market-buyer-b.out"; then
  echo "::error::Both concurrent buyers reported success for one listing."
  exit 1
fi
if ! grep -q '"ok": true' "$tmp_dir/market-buyer-a.out" "$tmp_dir/market-buyer-b.out"; then
  echo "::error::Neither concurrent buyer completed the marketplace purchase."
  cat "$tmp_dir/market-buyer-a.out" "$tmp_dir/market-buyer-b.out"
  exit 1
fi
if ! grep -q '"code": "listing_not_available"' "$tmp_dir/market-buyer-a.out" "$tmp_dir/market-buyer-b.out"; then
  echo "::error::Losing concurrent buyer did not receive listing_not_available."
  cat "$tmp_dir/market-buyer-a.out" "$tmp_dir/market-buyer-b.out"
  exit 1
fi

cat > "$tmp_dir/market-concurrency-assertions.sql" <<'SQL'
DO $market_race$
DECLARE
  v_buyer bigint;
BEGIN
  SELECT buyer_user_id INTO v_buyer
    FROM public.novara_farm_market_listings
   WHERE id='99000000-0000-4000-8000-000000000703'
     AND status='sold';
  IF v_buyer NOT IN (990000000012,990000000013) THEN
    RAISE EXCEPTION 'Concurrent market listing has no valid single buyer';
  END IF;
  IF (SELECT count(*) FROM public.novara_farm_market_trades
       WHERE listing_id='99000000-0000-4000-8000-000000000703')<>1
     OR (SELECT count(*) FROM public.novara_farm_actions
       WHERE action_id IN ('99000000-0000-4000-8000-000000000711',
                           '99000000-0000-4000-8000-000000000712'))<>1
     OR (SELECT coalesce(sum(delta),0) FROM public.novara_farm_token_ledger
       WHERE telegram_user_id IN (990000000012,990000000013)
         AND event_type='farm_market_buy'
         AND reference_id='99000000-0000-4000-8000-000000000703')<>-6
     OR (SELECT coalesce(sum(quantity),0) FROM public.novara_farm_inventory
       WHERE telegram_user_id IN (990000000012,990000000013)
         AND item_id='tomato')<>3 THEN
    RAISE EXCEPTION 'Concurrent market purchase caused duplicate trade, debit or item credit';
  END IF;
  RAISE NOTICE 'PASS: two concurrent buyers produced exactly one sale, one debit and one item credit.';
END
$market_race$;
SQL
docker cp "$tmp_dir/market-concurrency-assertions.sql" "$container_id:/tmp/novara-market-concurrency-assertions.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-market-concurrency-assertions.sql



# Race the global action UUID guard across the general, fishing and cooking
# action tables. Exactly one concurrent insert may win for a shared UUID.
run_action_uuid_race() {
  local specialized_table="$1"
  local action_uuid="$2"
  local race_tag="$3"
  local general_user=990000000012
  local specialized_user=990000000013

  docker exec "$container_id" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c \
    "INSERT INTO public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
     VALUES ('$action_uuid',$general_user,'race_general_$race_tag','{}'::jsonb)" \
    > "$tmp_dir/$race_tag-general.out" 2>&1 &
  local general_pid=$!

  docker exec "$container_id" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c \
    "INSERT INTO public.$specialized_table(action_id,telegram_user_id,response)
     VALUES ('$action_uuid',$specialized_user,'{}'::jsonb)" \
    > "$tmp_dir/$race_tag-specialized.out" 2>&1 &
  local specialized_pid=$!

  local general_ok=0
  local specialized_ok=0
  if wait "$general_pid"; then general_ok=1; fi
  if wait "$specialized_pid"; then specialized_ok=1; fi

  if [ "$general_ok" -eq "$specialized_ok" ]; then
    echo "::error::UUID race $race_tag expected exactly one successful insert."
    cat "$tmp_dir/$race_tag-general.out" "$tmp_dir/$race_tag-specialized.out"
    return 1
  fi

  if ! grep -q "action_id_conflict" "$tmp_dir/$race_tag-general.out" "$tmp_dir/$race_tag-specialized.out"; then
    echo "::error::UUID race $race_tag loser did not receive action_id_conflict."
    cat "$tmp_dir/$race_tag-general.out" "$tmp_dir/$race_tag-specialized.out"
    return 1
  fi

  local total
  total=$(docker exec "$container_id" psql -U postgres -d postgres -X -At -v ON_ERROR_STOP=1 -c \
    "SELECT
       (SELECT count(*) FROM public.novara_farm_actions WHERE action_id='$action_uuid')
       +
       (SELECT count(*) FROM public.$specialized_table WHERE action_id='$action_uuid')")
  if [ "$total" != "1" ]; then
    echo "::error::UUID race $race_tag left $total action rows instead of one."
    return 1
  fi
  echo "PASS: concurrent general/$specialized_table UUID race allowed exactly one insert."
}

run_action_uuid_race "novara_farm_fishing_actions" "99000000-0000-4000-8000-000000000721" "fishing-uuid"
run_action_uuid_race "novara_farm_cook_actions" "99000000-0000-4000-8000-000000000722" "cooking-uuid"
