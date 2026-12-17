#!/usr/bin/env bash
# Uses the Supabase CLI-generated migration when present; otherwise validates the reviewed source patch.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
ROOT="${GITHUB_WORKSPACE:-$(pwd)}"
GENERATED_PATCH="$(find "$ROOT/supabase/migrations" -maxdepth 1 -type f -name '*_novara_wallet_adjustment_privilege_remediation.sql' -print -quit 2>/dev/null || true)"
if [[ -n "$GENERATED_PATCH" ]]; then
  PATCH="$GENERATED_PATCH"
else
  PATCH="$ROOT/supabase/changes/20261216_novara_wallet_adjustment_privilege_remediation.sql"
fi

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
$roles$;

CREATE TABLE public.novara_wallet_balance_adjustments (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null,
  adjustment_key text not null,
  amount numeric not null check (amount<>0),
  created_at timestamptz not null default now(),
  constraint novara_wallet_balance_adjustments_source_unique unique (telegram_user_id,adjustment_key)
);
ALTER TABLE public.novara_wallet_balance_adjustments ENABLE ROW LEVEL SECURITY;

-- Simulate the broad live Staging table ACL before remediation.
GRANT ALL PRIVILEGES ON TABLE public.novara_wallet_balance_adjustments TO PUBLIC, anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.novara_wallet_balance_adjustments_id_seq TO service_role;
GRANT ALL PRIVILEGES ON SEQUENCE public.novara_wallet_balance_adjustments_id_seq TO PUBLIC, anon, authenticated;

INSERT INTO public.novara_wallet_balance_adjustments(telegram_user_id,adjustment_key,amount)
VALUES (700001,'preserve-existing-row',1.25);
SQL

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$PATCH"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $verify$
DECLARE
  v_table oid := 'public.novara_wallet_balance_adjustments'::regclass;
  v_sequence oid := 'public.novara_wallet_balance_adjustments_id_seq'::regclass;
  v_owner text;
  v_rows integer;
BEGIN
  SELECT pg_get_userbyid(relowner) INTO v_owner FROM pg_class WHERE oid=v_table;
  SELECT count(*) INTO v_rows FROM public.novara_wallet_balance_adjustments;

  IF v_owner<>'postgres' OR v_rows<>1 THEN
    RAISE EXCEPTION 'Table/data preservation failed: owner %, rows %',v_owner,v_rows;
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=v_table) THEN
    RAISE EXCEPTION 'RLS is not enabled';
  END IF;

  IF NOT has_table_privilege('service_role',v_table,'SELECT')
     OR NOT has_table_privilege('service_role',v_table,'INSERT')
     OR NOT has_table_privilege('service_role',v_table,'UPDATE')
     OR NOT has_table_privilege('service_role',v_table,'DELETE') THEN
    RAISE EXCEPTION 'service_role lost required DML privileges';
  END IF;
  IF has_table_privilege('service_role',v_table,'TRUNCATE')
     OR has_table_privilege('service_role',v_table,'REFERENCES')
     OR has_table_privilege('service_role',v_table,'TRIGGER')
     OR has_table_privilege('service_role',v_table,'MAINTAIN') THEN
    RAISE EXCEPTION 'service_role retains structural/maintenance privileges';
  END IF;

  IF has_table_privilege('anon',v_table,'SELECT')
     OR has_table_privilege('anon',v_table,'INSERT')
     OR has_table_privilege('anon',v_table,'UPDATE')
     OR has_table_privilege('anon',v_table,'DELETE')
     OR has_table_privilege('authenticated',v_table,'SELECT')
     OR has_table_privilege('authenticated',v_table,'INSERT')
     OR has_table_privilege('authenticated',v_table,'UPDATE')
     OR has_table_privilege('authenticated',v_table,'DELETE') THEN
    RAISE EXCEPTION 'anon/authenticated still have wallet table access';
  END IF;

  IF (SELECT count(*) FROM aclexplode(coalesce((SELECT relacl FROM pg_class WHERE oid=v_table), acldefault('r',(SELECT relowner FROM pg_class WHERE oid=v_table)))) a WHERE a.grantee='service_role'::regrole AND a.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE') AND NOT a.is_grantable)<>4
     OR EXISTS (SELECT 1 FROM aclexplode(coalesce((SELECT relacl FROM pg_class WHERE oid=v_table), acldefault('r',(SELECT relowner FROM pg_class WHERE oid=v_table)))) a WHERE a.grantee='service_role'::regrole AND (a.privilege_type NOT IN ('SELECT','INSERT','UPDATE','DELETE') OR a.is_grantable)) THEN
    RAISE EXCEPTION 'service_role table ACL is not exactly DML-only';
  END IF;

  IF (SELECT count(*) FROM aclexplode(coalesce((SELECT relacl FROM pg_class WHERE oid=v_sequence), acldefault('S',(SELECT relowner FROM pg_class WHERE oid=v_sequence)))) a WHERE a.grantee='service_role'::regrole AND a.privilege_type IN ('USAGE','SELECT') AND NOT a.is_grantable)<>2
     OR EXISTS (SELECT 1 FROM aclexplode(coalesce((SELECT relacl FROM pg_class WHERE oid=v_sequence), acldefault('S',(SELECT relowner FROM pg_class WHERE oid=v_sequence)))) a WHERE a.grantee='service_role'::regrole AND (a.privilege_type NOT IN ('USAGE','SELECT') OR a.is_grantable)) THEN
    RAISE EXCEPTION 'service_role sequence ACL is not exactly USAGE/SELECT';
  END IF;

  IF NOT has_sequence_privilege('service_role',v_sequence,'USAGE')
     OR NOT has_sequence_privilege('service_role',v_sequence,'SELECT')
     OR has_sequence_privilege('anon',v_sequence,'USAGE')
     OR has_sequence_privilege('authenticated',v_sequence,'USAGE') THEN
    RAISE EXCEPTION 'Wallet identity sequence privileges are incorrect';
  END IF;
END
$verify$;

SELECT 'NOVARA wallet adjustment privilege remediation: PASS' AS result;
SQL
