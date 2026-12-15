import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/changes/20261214_novara_farming_sale_ledger_classification.sql", import.meta.url),
  "utf8",
);

test("direct shop issuance is separated from player-to-player market transfers", () => {
  assert.match(migration, /'farm_shop_sale'/);
  assert.match(migration, /farm_market_sale/);
  assert.match(migration, /novara_farm_sell_crop\(bigint,text,integer,uuid\)/);
  assert.match(migration, /v_old_count<>2/);
  assert.match(migration, /v_new_count<>2/);
  assert.match(migration, /v_def:=replace\(v_def,'farm_market_sale','farm_shop_sale'\)/);
});

test("daily shop cap counts only new shop payouts", () => {
  assert.match(migration, /farm_shop_sale/);
  assert.match(migration, /novara_farm_token_ledger_event_type_check/);
  assert.match(migration, /farm_market_buy/);
  assert.match(migration, /farm_daily_task_reward/);
});
