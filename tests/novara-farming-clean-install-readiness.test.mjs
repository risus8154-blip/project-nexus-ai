import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const core = readFileSync(new URL("../supabase/changes/novara_core_schema_preview.sql", import.meta.url), "utf8");
const economy = readFileSync(new URL("../supabase/changes/20261213_novara_farming_token_economy.sql", import.meta.url), "utf8");
const progression = readFileSync(new URL("../supabase/changes/20261213_novara_farming_xp_land_progression.sql", import.meta.url), "utf8");
const readiness = readFileSync(new URL("../docs/NOVARA_FARMING_CLEAN_INSTALL_READINESS.md", import.meta.url), "utf8");
const migrationMap = readFileSync(new URL("../supabase/bootstrap/MIGRATION_DEPENDENCIES.md", import.meta.url), "utf8");
const liveRpc = readFileSync(new URL("../scripts/test-novara-staging-live-farming-rpc.sh", import.meta.url), "utf8");
const concurrencyWorkflow = readFileSync(new URL("../.github/workflows/novara-farming-postgres-concurrency.yml", import.meta.url), "utf8");
const baselineWorkflow = readFileSync(new URL("../.github/workflows/novara-canonical-schema-baseline.yml", import.meta.url), "utf8");
const schemaAuditWorkflow = readFileSync(new URL("../.github/workflows/novara-staging-schema-audit.yml", import.meta.url), "utf8");

test("core preview is not misrepresented as a complete NOVARA/Farming bootstrap", () => {
  assert.match(core, /create table if not exists public\.novara_players/);
  assert.match(core, /create table if not exists public\.novara_telegram_account_bindings/);
  assert.doesNotMatch(core, /create table if not exists public\.novara_token_ledger/);
  assert.doesNotMatch(core, /create table if not exists public\.novara_farms/);
  assert.match(readiness, /Canonical migration-chain replay: \*\*NOT VERIFIED\*\*/);
});

test("Farming token economy depends on existing core objects", () => {
  assert.match(economy, /references public\.novara_players/);
  assert.match(economy, /public\.novara_token_ledger/);
  assert.match(readiness, /depends on pre-existing core NOVARA objects/);
});

test("progression migration patches an existing Farming RPC and is not a blank-database base migration", () => {
  assert.match(progression, /pg_get_functiondef\('public\.novara_farm_action\(/);
  assert.match(progression, /Could not locate existing harvest XP assignment/);
  assert.match(readiness, /forward patches of deployed functions/);
});

test("live RPC verification is distinguished from the isolated imitation harness", () => {
  assert.match(readiness, /Actual live Staging RPC verification run 49333232144 passed/);
  assert.match(readiness, /isolated PostgreSQL concurrency harness remains a test-only imitation/);
  assert.match(readiness, /not a 500,000-concurrent-player load test/);
});

test("no Supabase CLI config is silently assumed for a clean-install test", () => {
  assert.equal(existsSync(new URL("../supabase/config.toml", import.meta.url)), false);
});

test("live Staging RPC test uses a reserved synthetic identity and guaranteed cleanup", () => {
  for (const marker of [
    'readonly TEST_USER_ID="9000000000000000000"',
    "FIXTURE_CREATED=1",
    "trap cleanup EXIT",
    "trap 'exit 130' INT",
    "trap 'exit 143' TERM",
    "delete from public.novara_farm_actions",
    "delete from public.novara_farm_action_rate_limits",
    "delete from public.novara_farm_token_ledger",
    "delete from public.novara_farms",
    "delete from public.novara_players",
    "set local role service_role",
    "Expected 8 RPC responses",
    "fresh !== 1 || duplicates !== 7",
    "field_action_rate_limited",
    "field_action_daily_limit",
  ]) assert.ok(liveRpc.includes(marker), "live RPC safety check missing: " + marker);
  assert.doesNotMatch(concurrencyWorkflow, /if: github\\.event_name == 'push'/);
  assert.doesNotMatch(concurrencyWorkflow, /NOVARA_STAGING_DB_URL/);
  assert.doesNotMatch(concurrencyWorkflow, /^  push:/m);
  assert.doesNotMatch(baselineWorkflow, /^  push:/m);
  assert.match(baselineWorkflow, /confirm_baseline_commit/);
  assert.match(baselineWorkflow, /inputs.confirm_baseline_commit == 'YES'/);
  assert.doesNotMatch(schemaAuditWorkflow, /^  push:/m);
  assert.doesNotMatch(schemaAuditWorkflow, /workflow_call:/);
  assert.match(schemaAuditWorkflow, /confirm_staging_audit/);
  assert.match(schemaAuditWorkflow, /inputs.confirm_staging_audit == 'YES'/);
});

test("historical SQL dependencies are documented without claiming a full order", () => {
  for (const marker of [
    "novara_core_schema_preview.sql",
    "20261212_novara_hourly_mining_referrals_supply.sql",
    "20261213_novara_farming_token_economy.sql",
    "20261213_novara_farming_xp_land_progression.sql",
    "20261214_novara_farming_growth_time_plus_30_percent.sql",
    "20261214_novara_farming_field_action_rate_limit.sql",
    "**not** an executable migration-order manifest",
    "Unlisted files and their cross-dependencies still require review",
  ]) assert.ok(migrationMap.includes(marker), "missing migration dependency note: " + marker);
});
