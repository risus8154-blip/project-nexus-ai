import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const ledgerMigration = readFileSync(new URL("supabase/changes/20261214_novara_farming_sale_ledger_classification.sql", root), "utf8");
const capMigration = readFileSync(new URL("supabase/changes/20261214_novara_farming_timing_sale_cap_guard.sql", root), "utf8");

test("farm shop issuance and player market transfers have distinct ledger event types", () => {
  assert.match(ledgerMigration, /farm_shop_sale/);
  assert.match(ledgerMigration, /farm_market_sale/);
  assert.match(ledgerMigration, /novara_farm_sell_crop\(bigint,text,integer,uuid\)/);
  assert.match(ledgerMigration, /v_old_count<>2/);
  assert.match(ledgerMigration, /v_new_count<>2/);
});

test("candidate sale-cap scenarios use 45-day net recovery and remain inactive", () => {
  const candidates = [0.25, 0.5, 1, 2, 5, 10];
  const expected = [6, 12, 23, 45, 113, 225];
  candidates.forEach((cap, i) => assert.equal(Math.ceil(45 * cap * 0.5), expected[i]));
  assert.match(capMigration, /daily_sale_cap_not_configured/);
  assert.doesNotMatch(capMigration, /insert into public\.novara_farm_daily_sale_cap_config/i);
});

test("budgeted delivery inputs are capped, but token rewards remain too small for most upper tiers", () => {
  const proposedRewards = [0.11, 0.15, 0.19, 0.23, 0.27];
  const minimumSeasonAverageInputs = [0.2, 0.3, 0.4, 0.5, 0.602];
  const bestCaseShopNet = 0.125; // 0.25 gross cap at a 50% gross margin.
  assert.ok(minimumSeasonAverageInputs[0] < proposedRewards[0] + bestCaseShopNet);
  for (let i = 1; i < proposedRewards.length; i++) {
    assert.ok(minimumSeasonAverageInputs[i] > proposedRewards[i] + bestCaseShopNet);
  }
});
