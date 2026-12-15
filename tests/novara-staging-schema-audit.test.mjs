import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/novara-staging-schema-audit.yml", import.meta.url), "utf8");
const validator = readFileSync(new URL("../scripts/validate-novara-staging-db-url.mjs", import.meta.url), "utf8");
const restore = readFileSync(new URL("../scripts/test-novara-staging-schema-restore.sh", import.meta.url), "utf8");
const runtimeSeed = readFileSync(new URL("../supabase/bootstrap/novara_runtime_seed.sql", import.meta.url), "utf8");
const bootstrapReadme = readFileSync(new URL("../supabase/bootstrap/README.md", import.meta.url), "utf8");

test("Staging schema audit is manual or reusable and serializes executions", () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /workflow_call:/);
  assert.match(workflow, /confirm_staging_audit/);
  assert.match(workflow, /inputs.confirm_staging_audit == 'YES'/);
  assert.doesNotMatch(workflow, /^  push:/m);
  assert.match(workflow, /cancel-in-progress: false/);
});

test("schema audit exports public schema and ACLs without ownership or table data", () => {
  assert.match(workflow, /pg_dump "\$STAGING_DB_URL" --schema-only --no-owner/);
  assert.doesNotMatch(workflow, /pg_dump[^\n]*--no-privileges/);
  assert.match(workflow, /--schema=public/);
  assert.match(workflow, /Export schema and ACLs only/);
  assert.doesNotMatch(workflow, /pg_dump[^\n]*--data-only/);
  assert.doesNotMatch(workflow, /pg_dump[^\n]*--inserts/);
});

test("repository checkout and database target validation precede PostgreSQL installation or connection", () => {
  const checkoutAt = workflow.indexOf("uses: actions/checkout@v4");
  const validateAt = workflow.indexOf("node scripts/validate-novara-staging-db-url.mjs");
  const installAt = workflow.indexOf("Install PostgreSQL client");
  const dumpAt = workflow.indexOf("pg_dump");
  assert.ok(checkoutAt >= 0 && validateAt > checkoutAt && installAt > validateAt && dumpAt > installAt);

  // Assert policy fields rather than duplicating a brittle escaped regex from the validator.
  for (const marker of [
    "staging_session_pooler_host:",
    "staging_pooler_username:",
    "session_mode_port:",
    'url.searchParams.get("sslmode")',
  ]) assert.ok(validator.includes(marker), "validator is missing " + marker);
});

test("schema audit asserts the production Farming action and rate-limit invariants", () => {
  for (const marker of [
    "CREATE( OR REPLACE)? FUNCTION public.novara_farm_action",
    "novara_farm_action_rate_limits",
    "novara_farm_actions",
    "pg_advisory_xact_lock",
    "field_action_rate_limited",
    "field_action_daily_limit",
  ]) assert.ok(workflow.includes(marker), "missing schema marker: " + marker);
});

test("schema audit keeps ACL statements available for disposable bootstrap validation", () => {
  assert.match(workflow, /--schema-only --no-owner/);
  assert.doesNotMatch(workflow, /--no-privileges/);
  assert.match(workflow, /Upload schema-only audit artifact/);
});

test("schema snapshot is restored into a blank PostgreSQL 17 database with ACL and RLS assertions", () => {
  assert.match(workflow, /image: postgres:17/);
  assert.match(workflow, /Restore schema-only snapshot into disposable PostgreSQL 17/);
  assert.match(workflow, /bash scripts\/test-novara-staging-schema-restore\.sh novara-staging-schema\.sql/);
  for (const marker of [
    "DROP SCHEMA public CASCADE",
    "CREATE ROLE anon NOLOGIN",
    "CREATE ROLE authenticated NOLOGIN",
    "CREATE ROLE service_role NOLOGIN BYPASSRLS",
    "CREATE ROLE supabase_admin NOLOGIN BYPASSRLS",
    "c.relrowsecurity",
    "SECURITY DEFINER",
    "search_path=\"\"",
    "has_function_privilege('anon'",
    "has_function_privilege('service_role'",
    "novara_farm_action_rate_limits",
    "Schema-only bootstrap unexpectedly restored player or token data",
    "NOVARA game-economy runtime seed is missing or incorrect",
    "Fruit Patch runtime seeds must remain six inactive 4,680-second configs",
    "Unverified daily rewards, sale caps and land pricing must remain unconfigured",
  ]) assert.ok(restore.includes(marker), "missing clean-restore assertion: " + marker);
  for (const marker of [
    "10000000000",
    "3000000000",
    "4680",
    "('tomato'",
    "('lemon'",
    "('blueberry'",
    "('orange'",
    "('apple'",
    "('banana'",
    "on conflict (id) do nothing",
    "on conflict (crop_id) do nothing",
    "referral_payouts_enabled then",
    "novara_farm_daily_reward_schedules",
    "novara_farm_daily_sale_cap_config",
    "novara_farm_land_economy_config",
  ]) assert.ok(runtimeSeed.includes(marker), "missing runtime seed invariant: " + marker);
  assert.match(bootstrapReadme, /not a replay of\s+the historical/);
});

test("live Staging audit checks Farming RLS, RPC hardening, grants and action cap", () => {
  for (const marker of [
    "Verify live Staging RLS and RPC privileges",
    "pg_class c",
    "c.relname LIKE 'novara_farm_%'",
    "NOT c.relrowsecurity",
    "SECURITY DEFINER",
    "search_path=\"\"",
    "has_function_privilege('anon'",
    "has_function_privilege('authenticated'",
    "has_function_privilege('service_role'",
    "novara_farm_action_rate_limits_action_count_check",
    "10000",
  ]) assert.ok(workflow.includes(marker), "missing live schema audit assertion: " + marker);
  assert.match(workflow, /psql "\$STAGING_DB_URL" -X -v ON_ERROR_STOP=1/);
});

test("schema-only artifact is retained for 90 days and workflow has read-only repository permissions", () => {
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.match(workflow, /retention-days: 90/);
  assert.match(workflow, /never table data/i);
});
