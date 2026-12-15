import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const deliverySql = readFileSync(new URL("supabase/changes/20261214_novara_farming_delivery_seed_budget.sql", root), "utf8");
const seasonSql = readFileSync(new URL("supabase/changes/20261213_novara_farming_live_season_calendar.sql", root), "utf8");
const rewardClaimSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql", root), "utf8");
const scheduleSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql", root), "utf8");
const gateSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_economy_verification_gate.sql", root), "utf8");

const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
const DAILY_NET_FLOOR_CENTS = 1;
const RECOVERY_DAYS = 45;
const GAME_POOL_NOVARA = 3_000_000_000;
const STRESS_DAU = 1_000_000;

const TIERS = [
  { min: 1, max: 10, orders: 2, budgetCents: 20 },
  { min: 11, max: 25, orders: 3, budgetCents: 30 },
  { min: 26, max: 50, orders: 4, budgetCents: 50 },
  { min: 51, max: 75, orders: 5, budgetCents: 75 },
  { min: 76, max: 100, orders: 6, budgetCents: 100 },
];

function parseDeliveryCatalogue() {
  const rows = [...deliverySql.matchAll(/\('([^']+)',(\d+),([\d.]+)(?:::numeric)?\)/g)];
  assert.equal(rows.length, 23, "delivery selector must retain all 23 field crops");
  return rows.map((row) => ({
    id: row[1],
    unlockLevel: Number(row[2]),
    seedCostCents: Math.round(Number(row[3]) * 100),
  }));
}

function parseSeasonCatalogue() {
  const seasons = new Map();
  for (const match of seasonSql.matchAll(/when '([^']+)' then array\[([^\]]+)\]::text\[\]/g)) {
    seasons.set(match[1], [...match[2].matchAll(/'([^']+)'/g)].map((entry) => entry[1]));
  }
  return seasons;
}

const CROPS = parseDeliveryCatalogue();
const CROP_SEASONS = parseSeasonCatalogue();

function tierForLevel(level) {
  const tier = TIERS.find((candidate) => level >= candidate.min && level <= candidate.max);
  assert.ok(tier, `missing reward tier for level ${level}`);
  return tier;
}

function eligibleDeliveryCrops(level, season) {
  const tier = tierForLevel(level);
  return CROPS.filter((crop) => crop.unlockLevel <= level
    && crop.seedCostCents <= tier.budgetCents
    && CROP_SEASONS.get(crop.id)?.includes(season));
}

function boardInputRange(level, season) {
  const tier = tierForLevel(level);
  const eligible = eligibleDeliveryCrops(level, season);
  assert.ok(eligible.length > 0, `no eligible delivery crop for level ${level}, ${season}`);
  const costs = eligible.map((crop) => crop.seedCostCents);
  return {
    minimumCents: Math.min(...costs) * tier.orders,
    maximumCents: Math.max(...costs) * tier.orders,
  };
}

function buildCandidateSchedule() {
  return TIERS.map((tier) => {
    let maximumBoardInputCents = 0;
    for (let level = tier.min; level <= tier.max; level += 1) {
      for (const season of SEASONS) {
        maximumBoardInputCents = Math.max(
          maximumBoardInputCents,
          boardInputRange(level, season).maximumCents,
        );
      }
    }
    return {
      ...tier,
      maximumBoardInputCents,
      rewardCents: maximumBoardInputCents + DAILY_NET_FLOOR_CENTS,
      landPriceCents: (maximumBoardInputCents + DAILY_NET_FLOOR_CENTS) * RECOVERY_DAYS,
    };
  });
}

const CANDIDATE_SCHEDULE = buildCandidateSchedule();

test("candidate model covers every one of the 100 levels in all four seasons", () => {
  assert.equal(CROPS.length, 23);
  assert.equal(CROP_SEASONS.size, 29);
  let boardCount = 0;
  for (let level = 1; level <= 100; level += 1) {
    for (const season of SEASONS) {
      const range = boardInputRange(level, season);
      assert.ok(range.minimumCents > 0);
      assert.ok(range.maximumCents >= range.minimumCents);
      boardCount += 1;
    }
  }
  assert.equal(boardCount, 400);
});

test("inactive candidate rewards cover the worst eligible delivery input plus a positive net floor", () => {
  assert.deepEqual(CANDIDATE_SCHEDULE.map((tier) => ({
    band: `${tier.min}-${tier.max}`,
    maxInput: tier.maximumBoardInputCents,
    reward: tier.rewardCents,
  })), [
    { band: "1-10", maxInput: 40, reward: 41 },
    { band: "11-25", maxInput: 60, reward: 61 },
    { band: "26-50", maxInput: 200, reward: 201 },
    { band: "51-75", maxInput: 250, reward: 251 },
    { band: "76-100", maxInput: 600, reward: 601 },
  ]);

  for (let level = 1; level <= 100; level += 1) {
    const tier = tierForLevel(level);
    const candidate = CANDIDATE_SCHEDULE.find((entry) => entry.min === tier.min);
    for (const season of SEASONS) {
      const board = boardInputRange(level, season);
      assert.ok(
        candidate.rewardCents - board.maximumCents >= DAILY_NET_FLOOR_CENTS,
        `level ${level}, ${season}: worst-case delivery input must leave at least 0.01 NOVARA`,
      );
    }
  }
});

test("45-day land prices use the maximum possible task net, not a discounted assumed input cost", () => {
  const expected = [
    { band: "1-10", reward: 41, landPrice: 1845 },
    { band: "11-25", reward: 61, landPrice: 2745 },
    { band: "26-50", reward: 201, landPrice: 9045 },
    { band: "51-75", reward: 251, landPrice: 11295 },
    { band: "76-100", reward: 601, landPrice: 27045 },
  ];
  assert.deepEqual(CANDIDATE_SCHEDULE.map((tier) => ({
    band: `${tier.min}-${tier.max}`,
    reward: tier.rewardCents,
    landPrice: tier.landPriceCents,
  })), expected);

  // Existing stock, free transfers, or low-cost market inventory can make a
  // player's marginal input cost approach zero. Gross reward is therefore the
  // conservative upper bound on legitimate daily task net earnings.
  for (const tier of CANDIDATE_SCHEDULE) {
    assert.equal(tier.landPriceCents, RECOVERY_DAYS * tier.rewardCents);
    assert.ok(tier.landPriceCents / tier.rewardCents >= RECOVERY_DAYS);
  }

  const pricesByDestinationLevel = Array.from({ length: 99 }, (_, index) => index + 2);
  assert.equal(pricesByDestinationLevel.length, 99);
  for (const destinationLevel of pricesByDestinationLevel) {
    const tier = tierForLevel(destinationLevel);
    const candidate = CANDIDATE_SCHEDULE.find((entry) => entry.min === tier.min);
    assert.equal(candidate.landPriceCents, candidate.rewardCents * 45);
  }
});

test("highest-tier pool exposure is surfaced instead of silently treated as funded", () => {
  const highestTier = CANDIDATE_SCHEDULE.at(-1);
  const dailyWorstCase = highestTier.rewardCents / 100 * STRESS_DAU;
  const poolRunwayDays = GAME_POOL_NOVARA / dailyWorstCase;
  assert.equal(dailyWorstCase, 6_010_000);
  assert.ok(poolRunwayDays > 499 && poolRunwayDays < 500);
  assert.match(rewardClaimSql, /game_reward_pool_exhausted/);
  assert.match(rewardClaimSql, /pool_used=pool_used\+v_reward/);
  assert.match(rewardClaimSql, /pg_catalog\.pg_advisory_xact_lock/);
});

test("candidate remains inactive and the existing fail-closed activation gate is preserved", () => {
  assert.match(rewardClaimSql, /daily_chores_incomplete/);
  assert.match(rewardClaimSql, /daily_deliveries_incomplete/);
  assert.match(rewardClaimSql, /where s\.active=true/);
  assert.match(scheduleSql, /'land_economy_not_configured'/);
  assert.doesNotMatch(scheduleSql, /insert into public\.novara_farm_land_economy_config/i);
  assert.doesNotMatch(scheduleSql, /insert into public\.novara_farm_daily_reward_schedules/i);
  assert.match(gateSql, /economy_verified boolean not null default false/i);
});
