#!/usr/bin/env bash
set -euo pipefail

schema_file="${1:-supabase/bootstrap/novara_staging_schema.sql}"
seed_file="${2:-supabase/bootstrap/novara_runtime_seed.sql}"
test -s "$schema_file"
test -s "$seed_file"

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
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    CREATE ROLE supabase_admin NOLOGIN BYPASSRLS;
  END IF;
END
$roles$;
DROP SCHEMA public CASCADE;
SQL

docker cp "$tmp_dir/roles.sql" "$container_id:/tmp/novara-bootstrap-roles.sql"
docker cp "$schema_file" "$container_id:/tmp/novara-staging-schema.sql"
docker cp "$seed_file" "$container_id:/tmp/novara-runtime-seed.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-bootstrap-roles.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-staging-schema.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-runtime-seed.sql

cat > "$tmp_dir/assertions.sql" <<'SQL'
DO $audit$
DECLARE
  v_table_count integer;
  v_unprotected text;
  v_action_oid regprocedure := 'public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure;
  v_security_definer boolean;
  v_config text[];
  v_definer_count integer;
  v_unsafe_definer_functions text;
  v_ludo_objects text;
BEGIN
  SELECT count(*)::integer
    INTO v_table_count
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r';
  IF v_table_count < 35 THEN
    RAISE EXCEPTION 'Unexpectedly few public tables restored: %', v_table_count;
  END IF;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
    INTO v_unprotected
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND NOT c.relrowsecurity;
  IF v_unprotected IS NOT NULL THEN
    RAISE EXCEPTION 'Restored tables without RLS: %', v_unprotected;
  END IF;

  SELECT p.prosecdef, p.proconfig
    INTO v_security_definer, v_config
    FROM pg_proc p
   WHERE p.oid = v_action_oid;
  IF NOT v_security_definer
     OR NOT ('search_path=""' = ANY(COALESCE(v_config, ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'Restored Farming action RPC lost SECURITY DEFINER or empty search_path';
  END IF;

  IF has_function_privilege('anon', v_action_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_action_oid, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_action_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Restored Farming RPC grants do not match the Staging security contract';
  END IF;

  SELECT count(*)::integer
    INTO v_definer_count
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.prosecdef;

  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text)
    INTO v_unsafe_definer_functions
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.prosecdef
     AND (
       NOT ('search_path=""' = ANY(COALESCE(p.proconfig, ARRAY[]::text[])))
       OR has_function_privilege('anon', p.oid, 'EXECUTE')
       OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
     );

  IF v_definer_count < 1 OR v_unsafe_definer_functions IS NOT NULL THEN
    RAISE EXCEPTION 'Unsafe public SECURITY DEFINER function configuration: %',
      COALESCE(v_unsafe_definer_functions, 'no SECURITY DEFINER functions found');
  END IF;

  IF has_table_privilege('anon', 'public.novara_farm_action_rate_limits', 'SELECT')
     OR has_table_privilege('authenticated', 'public.novara_farm_action_rate_limits', 'SELECT')
     OR has_table_privilege('anon', 'public.novara_farm_action_rate_limits', 'INSERT')
     OR has_table_privilege('authenticated', 'public.novara_farm_action_rate_limits', 'UPDATE') THEN
    RAISE EXCEPTION 'Restored rate-limit table is directly accessible to a client role';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.novara_ai_findings', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.novara_security_events', 'INSERT') THEN
    RAISE EXCEPTION 'Restored explicit service_role table ACLs are missing';
  END IF;

  SELECT string_agg(object_name, ', ' ORDER BY object_name)
    INTO v_ludo_objects
    FROM (
      SELECT c.relname AS object_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relname LIKE 'novara_ludo_%'
      UNION ALL
      SELECT p.proname AS object_name
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname LIKE 'novara_ludo_%'
    ) retired_ludo;
  IF v_ludo_objects IS NOT NULL THEN
    RAISE EXCEPTION 'Retired Ludo objects unexpectedly present in clean bootstrap: %', v_ludo_objects;
  END IF;

  IF (SELECT count(*) FROM public.novara_players) <> 0
     OR (SELECT count(*) FROM public.novara_farms) <> 0
     OR (SELECT count(*) FROM public.novara_token_ledger) <> 0 THEN
    RAISE EXCEPTION 'Schema-only bootstrap unexpectedly restored player or token data';
  END IF;

  IF (SELECT count(*) FROM public.novara_game_economy) <> 1
     OR NOT EXISTS (
       SELECT 1 FROM public.novara_game_economy
        WHERE id = 1
          AND total_supply = 10000000000
          AND game_pool = 3000000000
          AND pool_used = 0
          AND referral_payouts_enabled = false
     ) THEN
    RAISE EXCEPTION 'NOVARA game-economy runtime seed is missing or incorrect';
  END IF;

  IF (SELECT count(*) FROM public.novara_farm_fruit_timing_config) <> 6
     OR EXISTS (
       SELECT 1 FROM public.novara_farm_fruit_timing_config
        WHERE first_harvest_seconds <> 4680
           OR regrowth_seconds <> 4680
           OR active
     ) THEN
    RAISE EXCEPTION 'Fruit Patch runtime seeds must remain six inactive 4,680-second configs';
  END IF;

  IF EXISTS (SELECT 1 FROM public.novara_farm_daily_reward_schedules)
     OR EXISTS (SELECT 1 FROM public.novara_farm_daily_sale_cap_config)
     OR EXISTS (SELECT 1 FROM public.novara_farm_land_economy_config) THEN
    RAISE EXCEPTION 'Unverified daily rewards, sale caps and land pricing must remain unconfigured';
  END IF;

  RAISE NOTICE 'PASS: restored % public tables with RLS, % hardened SECURITY DEFINER functions, RPC ACLs, clean player/token tables and guarded runtime seeds.', v_table_count, v_definer_count;
END
$audit$;
SQL

docker cp "$tmp_dir/assertions.sql" "$container_id:/tmp/novara-bootstrap-assertions.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-bootstrap-assertions.sql
