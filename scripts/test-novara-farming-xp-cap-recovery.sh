#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${SCHEMA_SNAPSHOT:?SCHEMA_SNAPSHOT is required}"
: "${RECOVERED_MIGRATION:?RECOVERED_MIGRATION is required}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
$roles$;

DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
SQL

# Restore the canonical schema-only Staging snapshot into a disposable database.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SCHEMA_SNAPSHOT"

# Reapply the recovered historical migration. This is an idempotency/recovery
# check against the canonical post-migration snapshot, not a clean full-chain replay.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$RECOVERED_MIGRATION"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $verify$
DECLARE
  v_chore text := pg_get_functiondef('public.novara_farm_claim_chore(bigint,text,uuid)'::regprocedure);
  v_delivery text := pg_get_functiondef('public.novara_farm_claim_delivery(bigint,integer,uuid)'::regprocedure);
  v_constraint text;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO v_constraint
  FROM pg_constraint c
  WHERE c.conrelid = 'public.novara_farm_daily_chore_claims'::regclass
    AND c.conname = 'novara_farm_daily_chore_claims_xp_awarded_check';

  IF v_constraint IS NULL OR v_constraint NOT LIKE '%xp_awarded >= 0%' OR v_constraint NOT LIKE '%xp_awarded <= 2%' THEN
    RAISE EXCEPTION 'Recovered XP-award constraint is missing or incorrect: %', v_constraint;
  END IF;
  IF v_chore NOT LIKE '%action_id_conflict%' OR v_chore NOT LIKE '%xpRequested%' OR v_chore NOT LIKE '%xp_awarded%' THEN
    RAISE EXCEPTION 'Recovered chore-claim function contract is incomplete';
  END IF;
  IF v_delivery NOT LIKE '%action_id_conflict%' OR v_delivery NOT LIKE '%delivery_board_refresh_required%' OR v_delivery NOT LIKE '%xpRequested%' THEN
    RAISE EXCEPTION 'Recovered delivery-claim function contract is incomplete';
  END IF;
  IF v_chore LIKE '%xp_daily_cap_reached%' OR v_delivery LIKE '%xp_daily_cap_reached%' THEN
    RAISE EXCEPTION 'Obsolete board-level XP-cap rejection unexpectedly remains';
  END IF;
END
$verify$;

SELECT 'NOVARA recovered XP-cap claim migration replay: PASS' AS result;
SQL
