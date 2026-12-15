#!/usr/bin/env bash
set -euo pipefail

# This test restores only the schema-only snapshot into a disposable PostgreSQL 17
# container and replays the selected feature migrations for real SQL/ACL validation.
# service container, then re-applies the Farming feature migrations. It never
# connects to a shared Supabase project.
bash scripts/test-novara-staging-schema-restore.sh

container_id="$(docker ps --filter 'ancestor=postgres:17' --format '{{.ID}}' | head -n 1)"
if [[ -z "$container_id" ]]; then
  echo "::error::Disposable PostgreSQL 17 service container was not found."
  exit 1
fi

for migration in \
  supabase/changes/20261214_novara_farming_cooking.sql \
  supabase/changes/20261214_novara_farming_fishing_service.sql \
  supabase/changes/20261214_novara_farming_fish_market.sql
do
  test -s "$migration"
  name="$(basename "$migration")"
  docker cp "$migration" "$container_id:/tmp/$name"
  docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f "/tmp/$name"
done

cat > /tmp/novara-farming-feature-migration-assertions.sql <<'SQL'
DO $audit$
DECLARE
  v_oid regprocedure;
  v_def text;
  v_config text[];
  v_is_definer boolean;
  v_function text;
  v_ledger_constraint text;
BEGIN
  FOREACH v_function IN ARRAY ARRAY[
    'public.novara_farm_cook(bigint,text,integer,uuid)',
    'public.novara_farm_fishing_action(bigint,text,text,integer,uuid,uuid)',
    'public.novara_farm_get_fishing_state(bigint)'
  ] LOOP
    v_oid := v_function::regprocedure;
    SELECT prosecdef, proconfig, pg_get_functiondef(oid)
      INTO v_is_definer, v_config, v_def
      FROM pg_proc WHERE oid=v_oid;
    IF NOT v_is_definer OR NOT ('search_path=""'=ANY(COALESCE(v_config,ARRAY[]::text[]))) THEN
      RAISE EXCEPTION 'RPC % must be SECURITY DEFINER with empty search_path', v_function;
    END IF;
    IF has_function_privilege('anon',v_oid,'EXECUTE')
       OR has_function_privilege('authenticated',v_oid,'EXECUTE')
       OR NOT has_function_privilege('service_role',v_oid,'EXECUTE') THEN
      RAISE EXCEPTION 'RPC % grants are not service_role-only', v_function;
    END IF;
    IF v_function <> 'public.novara_farm_get_fishing_state(bigint)'
       AND position('hashtextextended' in v_def)=0 THEN
      RAISE EXCEPTION 'RPC % is missing global action-key serialization',v_function;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid='public.novara_farm_inventory'::regclass
       AND conname='novara_farm_inventory_item_id_check'
       AND pg_get_constraintdef(oid) LIKE '%moonfin_koi%'
  ) THEN
    RAISE EXCEPTION 'Fishing inventory items are missing from the inventory allow-list';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid='public.novara_farm_market_listings'::regclass
       AND conname='novara_farm_market_listings_item_id_check'
       AND pg_get_constraintdef(oid) LIKE '%moonfin_koi%'
  ) THEN
    RAISE EXCEPTION 'Fish are missing from the player-market allow-list';
  END IF;

  SELECT pg_get_constraintdef(oid)
    INTO v_ledger_constraint
    FROM pg_constraint
   WHERE conrelid='public.novara_farm_token_ledger'::regclass
     AND conname='novara_farm_token_ledger_event_type_check';
  IF v_ledger_constraint IS NULL
     OR position('farm_fishing_purchase' in v_ledger_constraint)=0 THEN
    RAISE EXCEPTION 'Fishing NOVARA ledger event type is missing; actual constraint: %',
      COALESCE(v_ledger_constraint,'<constraint not found>');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
     WHERE oid='public.novara_farm_cook_actions'::regclass AND relrowsecurity
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_class
     WHERE oid='public.novara_farm_fishing_actions'::regclass AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Cooking/Fishing idempotency tables must have RLS enabled';
  END IF;

  RAISE NOTICE 'PASS: Cooking, Fishing and Fish Market migrations replayed on disposable PostgreSQL 17; RPC ACLs, search_path, RLS and action-key locks verified.';
END
$audit$;
SQL

docker cp /tmp/novara-farming-feature-migration-assertions.sql "$container_id:/tmp/novara-farming-feature-migration-assertions.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-farming-feature-migration-assertions.sql

# Execute real transactional RPC smoke tests using synthetic rows; the SQL ends
# with ROLLBACK so no fixture data persists even inside the disposable service.
docker cp tests/sql/novara-farming-feature-rpc-smoke.sql "$container_id:/tmp/novara-farming-feature-rpc-smoke.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-farming-feature-rpc-smoke.sql

# Two independent psql sessions deliberately overlap on the same globally unique
# action UUID but different players. The first holds its transaction open after
# the RPC returns; the second must wait on the action-key advisory lock and then
# receive action_id_conflict rather than racing into a unique-key violation.
docker cp tests/sql/novara-farming-concurrency-fixtures.sql "$container_id:/tmp/novara-farming-concurrency-fixtures.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-farming-concurrency-fixtures.sql

docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -At \
  -c "BEGIN; SELECT public.novara_farm_cook(990011,'vegetable_stew',1,'99000000-0000-4000-8000-000000000011'::uuid); SELECT pg_sleep(1); COMMIT;" \
  > /tmp/novara-cook-race-first.log &
cook_first_pid=$!
sleep 0.2
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -At \
  -c "SELECT public.novara_farm_cook(990012,'vegetable_stew',1,'99000000-0000-4000-8000-000000000011'::uuid);" \
  > /tmp/novara-cook-race-second.log
wait "$cook_first_pid"
grep -q '"ok": true' /tmp/novara-cook-race-first.log
grep -q 'action_id_conflict' /tmp/novara-cook-race-second.log

docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -At \
  -c "BEGIN; SELECT public.novara_farm_fishing_action(990011,'cast','pond',NULL,NULL,'99000000-0000-4000-8000-000000000012'::uuid); SELECT pg_sleep(1); COMMIT;" \
  > /tmp/novara-fishing-race-first.log &
fishing_first_pid=$!
sleep 0.2
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -At \
  -c "SELECT public.novara_farm_fishing_action(990012,'cast','pond',NULL,NULL,'99000000-0000-4000-8000-000000000012'::uuid);" \
  > /tmp/novara-fishing-race-second.log
wait "$fishing_first_pid"
grep -q '"ok": true' /tmp/novara-fishing-race-first.log
grep -q 'action_id_conflict' /tmp/novara-fishing-race-second.log

echo "PASS: concurrent two-session Cooking and Fishing action-ID races serialize and reject cross-player reuse."
