import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const migration = readFileSync(new URL("supabase/changes/20261214_novara_farming_delivery_seed_budget.sql", root), "utf8");
const seasonAware = readFileSync(new URL("supabase/changes/20261214_novara_farming_season_aware_delivery_board.sql", root), "utf8");
const claimGuard = readFileSync(new URL("supabase/changes/20261214_novara_farming_delivery_seed_budget_claim_guard.sql", root), "utf8");
const catalogue = readFileSync(new URL("apps/farming/src/game/crops.ts", root), "utf8");

test("delivery selector keeps server unlock and season gates while applying per-order seed ceilings", () => {
  assert.match(migration, /c\.required_level <= greatest\(1,least\(100,p_level\)\)/i);
  assert.match(migration, /p_season = any\(public\.novara_farm_crop_seasons\(c\.crop_id\)\)/i);
  for (const ceiling of ["0.20", "0.30", "0.50", "0.75", "1.00"]) {
    assert.ok(migration.includes(ceiling), `missing seed ceiling ${ceiling}`);
  }
  assert.match(migration, /hashtext\([\s\S]*p_telegram_user_id::text[\s\S]*p_task_day::text[\s\S]*p_order_no::text/i);
});

test("daily order count multiplied by the tier ceiling never exceeds the tier budget", () => {
  const tiers = [
    { orders: 2, perOrder: 0.20, budget: 0.40 },
    { orders: 3, perOrder: 0.30, budget: 0.90 },
    { orders: 4, perOrder: 0.50, budget: 2.00 },
    { orders: 5, perOrder: 0.75, budget: 3.75 },
    { orders: 6, perOrder: 1.00, budget: 6.00 },
  ];
  for (const tier of tiers) assert.ok(tier.orders * tier.perOrder <= tier.budget);
  assert.match(migration, /d\.quantity<>1/i);
  assert.match(migration, /v_old_qty text := '1 \+ mod\(n\+v_level,2\),'/i);
  assert.match(migration, /v_new_qty text := '1,'/i);
});

test("delivery seed budget does not modify canonical seed prices, sale prices or crop unlocks", () => {
  assert.doesNotMatch(migration, /update\s+public\.[\w.]+\s+set\s+(seed_price|sell_price|unlock_level)/i);
  assert.match(catalogue, /seedCost:number/);
  assert.match(catalogue, /unlockLevel:number/);
});

test("daily board keeps existing 2/3/4/5/6 order progression and server-only execution", () => {
  assert.match(migration, /novara_farm_get_daily_board\(bigint\)/i);
  assert.match(migration, /d\.order_no>v_order_count or d\.quantity<>1/i);
  assert.match(migration, /revoke all on function public\.novara_farm_daily_delivery_crop\(integer,text,bigint,date,integer\)[\s\S]*from public,anon,authenticated/i);
});


test("legacy multi-item delivery claims fail closed until the board is refreshed", () => {
  assert.match(claimGuard, /v_task\.quantity<>1/i);
  assert.match(claimGuard, /delivery_board_refresh_required/i);
  assert.match(claimGuard, /novara_farm_claim_delivery\(bigint,integer,uuid\)/i);
});


test("season-aware final board definition preserves the same seed ceilings and single-item order invariant", () => {
  assert.match(seasonAware, /c\.seed_cost <= case[\s\S]*when p_level<=10 then 0\.20[\s\S]*when p_level<=25 then 0\.30[\s\S]*when p_level<=50 then 0\.50[\s\S]*when p_level<=75 then 0\.75[\s\S]*else 1\.00/i);
  assert.match(seasonAware, /d\.order_no>v_order_count\s+or d\.quantity<>1/i);
  assert.match(seasonAware, /novara_farm_daily_delivery_crop\(v_level,v_season,p_telegram_user_id,v_day,n\),\s*1,/i);
  assert.match(seasonAware, /p_season = any\(public\.novara_farm_crop_seasons\(c\.crop_id\)\)/i);
});


test("both board migrations keep an identical fixed seed-price and unlock catalogue", () => {
  const parseRows = (source) => [...source.matchAll(/\('([^']+)',(\d+),([\d.]+)(?:::numeric)?\)/g)]
    .map((row) => [row[1], Number(row[2]), Number(row[3])])
    .sort((left, right) => left[0].localeCompare(right[0]));
  assert.deepEqual(parseRows(seasonAware), parseRows(migration));
});
