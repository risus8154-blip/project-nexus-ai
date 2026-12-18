import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const curvePath = path.join(process.cwd(), "apps/farming/land-price-curve-v1.json");
const curve = JSON.parse(fs.readFileSync(curvePath, "utf8"));
const prices = curve.prices;

test("fixed land curve defines exactly one price for each destination level 2–100", () => {
  assert.equal(curve.version, "fixed-land-curve-v1");
  assert.equal(curve.status, "proposed-inactive");
  assert.equal(prices.length, 99);
  assert.deepEqual(prices.map(x => x.destination_land_level), Array.from({length:99}, (_,i)=>i+2));
  assert.equal(new Set(prices.map(x=>x.destination_land_level)).size, 99);
  assert.ok(prices.every(x => /^\d+\.\d{8}$/.test(x.fixed_upgrade_cost)));
});

test("fixed prices rise by 8% per level and never depend on player profit", () => {
  const amounts = prices.map(x=>Number(x.fixed_upgrade_cost));
  assert.equal(amounts[0], 1);
  for(let i=1;i<amounts.length;i++){
    assert.ok(amounts[i] > amounts[i-1], `level ${i+2} must cost more than previous level`);
    assert.ok(Math.abs(amounts[i] - Number((amounts[i-1]*1.08).toFixed(8))) <= 0.00000001);
  }
  assert.match(curve.rule,/Same fixed price for every player/i);
  assert.match(curve.rule,/independent of profit, loss/i);
  assert.equal(Object.hasOwn(curve,"player_profit_multiplier"),false);
});

test("99-level cumulative and milestone totals match the approved proposal", () => {
  const cost = level => Number(prices[level-2].fixed_upgrade_cost);
  const sum = (a,b) => Number(prices.slice(a-2,b-1).reduce((n,x)=>n+Number(x.fixed_upgrade_cost),0).toFixed(8));
  assert.equal(sum(2,101),25447.69972616);
  assert.equal(cost(10),1.85093021);
  assert.equal(cost(25),5.87146365);
  assert.equal(cost(50),40.21057314);
  assert.equal(cost(75),275.38111279);
  assert.equal(cost(100),1885.94072046);
  assert.equal(sum(2,11),12.48755784);
  assert.equal(sum(11,26),54.27720138);
  assert.equal(sum(26,51),463.57797822);
  assert.equal(sum(51,76),3174.80228524);
  assert.equal(sum(76,101),21742.55470348);
});

test("curve remains a proposal and does not activate land pricing", () => {
  const sql = fs.readFileSync(path.join(process.cwd(),"supabase/changes/20261218_novara_farming_fixed_land_prices.sql"),"utf8");
  assert.equal(curve.status,"proposed-inactive");
  assert.doesNotMatch(sql,/insert\s+into\s+public\.novara_farm_land_economy_config/i);
  assert.doesNotMatch(sql,/set\s+active\s*=\s*true/i);
});
