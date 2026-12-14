import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const core = readFileSync(new URL("../supabase/changes/novara_core_schema_preview.sql", import.meta.url), "utf8");
const economy = readFileSync(new URL("../supabase/changes/20261213_novara_farming_token_economy.sql", import.meta.url), "utf8");
const progression = readFileSync(new URL("../supabase/changes/20261213_novara_farming_xp_land_progression.sql", import.meta.url), "utf8");
const readiness = readFileSync(new URL("../docs/NOVARA_FARMING_CLEAN_INSTALL_READINESS.md", import.meta.url), "utf8");

test("core preview is not misrepresented as a complete NOVARA/Farming bootstrap", () => {
  assert.match(core, /create table if not exists public\.novara_players/);
  assert.match(core, /create table if not exists public\.novara_telegram_account_bindings/);
  assert.doesNotMatch(core, /create table if not exists public\.novara_token_ledger/);
  assert.doesNotMatch(core, /create table if not exists public\.novara_farms/);
  assert.match(readiness, /NOT VERIFIED \/ BLOCKED by missing complete bootstrap/);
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

test("live RPC concurrency is not claimed from the isolated imitation harness", () => {
  assert.match(readiness, /does \*\*not\*\* execute the live/);
  assert.match(readiness, /Actual live RPC multi-session stress test: \*\*NOT RUN\*\*/);
});

test("no Supabase CLI config is silently assumed for a clean-install test", () => {
  assert.equal(existsSync(new URL("../supabase/config.toml", import.meta.url)), false);
});
