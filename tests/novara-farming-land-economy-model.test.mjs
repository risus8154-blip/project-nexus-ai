import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cropSource = readFileSync(new URL("../apps/farming/src/game/crops.ts", import.meta.url), "utf8").split("export const FRUITS")[0];
const sql = readFileSync(new URL("../supabase/bootstrap/novara_staging_schema.sql", import.meta.url), "utf8");

const cropCatalogue = [...cropSource.matchAll(/\{id:"([^"]+)"[^}]*?seedCost:([0-9.]+)[^}]*?unlockLevel:(\d+)/g)]
  .map(([, id, seedCost, unlockLevel]) => ({ id, seedCost: Number(seedCost), unlockLevel: Number(unlockLevel) }));

function sqlFunction(name) {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}(`);
  assert.ok(start >= 0, `SQL function ${name} exists`);
  const end = sql.indexOf("\nCREATE FUNCTION public.", start + 30);
  return sql.slice(start, end < 0 ? undefined : end);
}

const deliverySql = sqlFunction("novara_farm_daily_delivery_crop");
const seasonSql = sqlFunction("novara_farm_crop_seasons");
const serverCatalogue = [...deliverySql.matchAll(/\('([^']+)',(\d+),([0-9.]+)(?:::numeric)?\)/g)]
  .map(([, id, unlockLevel, seedCost]) => ({ id, unlockLevel: Number(unlockLevel), seedCost: Number(seedCost) }));

const seasonMap = new Map([...seasonSql.matchAll(/when '([^']+)' then array\[([^\]]*)\]::text\[\]/g)]
  .map(([, id, values]) => [id, [...values.matchAll(/'([^']+)'/g)].map(([, season]) => season)]));

const tiers = [
  { min: 1, max: 10, orders: 2, perOrderCap: 0.20, expectedMaxInput: 0.40 },
  { min: 11, max: 25, orders: 3, perOrderCap: 0.30, expectedMaxInput: 0.60 },
  { min: 26, max: 50, orders: 4, perOrderCap: 0.50, expectedMaxInput: 2.00 },
  { min: 51, max: 75, orders: 5, perOrderCap: 0.75, expectedMaxInput: 2.50 },
  { min: 76, max: 100, orders: 6, perOrderCap: 1.00, expectedMaxInput: 6.00 },
];

test("NOVARA Farming candidate land economy: catalogue, 400-board bounds, 99 upgrades and pool runway", async (t) => {
  await t.test("keeps all 23 field seed prices and unlock levels identical between client and SQL selector", () => {
    assert.equal(cropCatalogue.length, 23);
    assert.equal(serverCatalogue.length, 23);
    const serverById = new Map(serverCatalogue.map((crop) => [crop.id, crop]));
    assert.equal(serverById.size, 23);
    for (const crop of cropCatalogue) {
      const server = serverById.get(crop.id);
      assert.ok(server, `server selector includes ${crop.id}`);
      assert.equal(server.seedCost, crop.seedCost, `${crop.id} fixed seed price`);
      assert.equal(server.unlockLevel, crop.unlockLevel, `${crop.id} XP unlock`);
      assert.ok(seasonMap.get(crop.id)?.length, `${crop.id} has at least one server season`);
    }
  });

  await t.test("covers all 100 XP levels and four seasons without empty delivery pools or budget overruns", () => {
    assert.equal(seasonMap.size, 29);
    const observedMax = new Map(tiers.map((tier) => [tier.min, 0]));
    let combinations = 0;
    for (let level = 1; level <= 100; level += 1) {
      const tier = tiers.find((item) => level >= item.min && level <= item.max);
      for (const season of ["Spring", "Summer", "Autumn", "Winter"]) {
        combinations += 1;
        const eligible = serverCatalogue.filter((crop) =>
          crop.unlockLevel <= level &&
          crop.seedCost <= tier.perOrderCap &&
          seasonMap.get(crop.id)?.includes(season)
        );
        assert.ok(eligible.length > 0, `eligible delivery crop at level ${level}, ${season}`);
        const worstCaseBoardInput = tier.orders * Math.max(...eligible.map((crop) => crop.seedCost));
        assert.ok(worstCaseBoardInput <= tier.expectedMaxInput + 1e-9,
          `board input within tier budget at level ${level}, ${season}`);
        observedMax.set(tier.min, Math.max(observedMax.get(tier.min), worstCaseBoardInput));
      }
    }
    assert.equal(combinations, 400);
    for (const tier of tiers) {
      assert.ok(Math.abs(observedMax.get(tier.min) - tier.expectedMaxInput) < 1e-9,
        `maximum eligible input for XP band ${tier.min}-${tier.max}`);
    }
  });

  await t.test("calculates candidate rewards with a 0.01 NOVARA net buffer and checks all 99 land destinations", () => {
    const candidateRewards = tiers.map((tier) => tier.expectedMaxInput + 0.01);
    assert.deepEqual(candidateRewards.map((value) => Number(value.toFixed(2))), [0.41, 0.61, 2.01, 2.51, 6.01]);
    const highestEligibleDailyNet = Math.max(...candidateRewards);
    const candidateLandPrice = Math.ceil(45 * highestEligibleDailyNet);
    assert.equal(highestEligibleDailyNet, 6.01);
    assert.equal(candidateLandPrice, 271);
    const destinationPrices = Array.from({ length: 99 }, (_, index) => ({
      destinationLevel: index + 2,
      candidatePrice: candidateLandPrice,
      pricedAgainstMaxEligibleXpLevel: 100,
    }));
    assert.equal(destinationPrices.length, 99);
    assert.equal(destinationPrices[0].destinationLevel, 2);
    assert.equal(destinationPrices.at(-1).destinationLevel, 100);
    for (const row of destinationPrices) {
      assert.equal(row.candidatePrice, 271);
      assert.ok(row.candidatePrice / highestEligibleDailyNet >= 45);
    }
  });

  await t.test("reports the dedicated-pool runway for high-tier daily claimants without treating it as a forecast", () => {
    const pool = 3_000_000_000;
    const highestTierReward = 6.01;
    const claimantCounts = [100_000, 250_000, 500_000, 1_000_000];
    const scenarios = claimantCounts.map((claimants) => ({
      claimants,
      dailyIssuance: claimants * highestTierReward,
      runwayDays: pool / (claimants * highestTierReward),
    }));
    assert.deepEqual(scenarios.map((item) => Math.round(item.dailyIssuance)), [
      601_000, 1_502_500, 3_005_000, 6_010_000,
    ]);
    assert.ok(scenarios[0].runwayDays > scenarios[1].runwayDays);
    assert.ok(scenarios[1].runwayDays > scenarios[2].runwayDays);
    assert.ok(scenarios[2].runwayDays > scenarios[3].runwayDays);
    assert.ok(Math.abs(scenarios.at(-1).runwayDays - 499.16805324459235) < 1e-9);
  });
});
