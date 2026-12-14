#!/usr/bin/env bash
set -euo pipefail

schema_file="${1:-novara-staging-schema.sql}"
test -s "$schema_file"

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
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-bootstrap-roles.sql
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-staging-schema.sql

cat > "$tmp_dir/assertions.sql" <<'SQL'
DO $audit$
DECLARE
  v_table_count integer;
  v_unprotected text;
  v_action_oid regprocedure := 'public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure;
  v_security_definer boolean;
  v_config text[];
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

  IF (SELECT count(*) FROM public.novara_players) <> 0
     OR (SELECT count(*) FROM public.novara_farms) <> 0
     OR (SELECT count(*) FROM public.novara_token_ledger) <> 0 THEN
    RAISE EXCEPTION 'Schema-only bootstrap unexpectedly restored player or token data';
  END IF;

  RAISE NOTICE 'PASS: restored % public tables with RLS, RPC hardening, ACLs and no player/token data.', v_table_count;
END
$audit$;
SQL

docker cp "$tmp_dir/assertions.sql" "$container_id:/tmp/novara-bootstrap-assertions.sql"
docker exec "$container_id" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/novara-bootstrap-assertions.sql
