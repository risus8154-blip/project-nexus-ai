import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const deliverySql = readFileSync(new URL("supabase/changes/20261214_novara_farming_season_aware_delivery_board.sql", root), "utf8");
const seasonSql = readFileSync(new URL("supabase/changes/20261213_novara_farming_live_season_calendar.sql", root), "utf8");
const rewardClaimSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql", root), "utf8");
const scheduleSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql", root), "utf8");
const gateSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_economy_verification_gate.sql", root), "utf8");
const budgetMigrationSql = readFileSync(new URL("supabase/changes/20261214_novara_farming_delivery_seed_budget.sql", root), "utf8");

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
    };
  });
}

const CANDIDATE_SCHEDULE = buildCandidateSchedule();

test("candidate model covers every one of the 100 levels in all four seasons", () => {
  assert.equal(CROPS.length, 23);
  assert.equal(CROP_SEASONS.size, 29);
  assert.match(deliverySql, /c\.seed_cost <= case[\s\S]*when p_level<=10 then 0\.20[\s\S]*else 1\.00/i);
  assert.match(deliverySql, /d\.quantity<>1/i);
  assert.match(deliverySql, /novara_farm_daily_delivery_crop\(v_level,v_season,p_telegram_user_id,v_day,n\),\s*1,/i);
  assert.match(budgetMigrationSql, /c\.seed_cost <= case[\s\S]*when p_level<=10 then 0\.20[\s\S]*else 1\.00/i);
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

test("all 99 land destinations protect against the highest XP tier allowed by the upgrade RPC", () => {
  // The live source rule is XP level >= next land level, not exact equality.
  // A level-100 player can therefore upgrade any lower land destination.
  assert.match(scheduleSql, /if v_xp_level<v_next then/i);
  const highestPossibleDailyNetCents = Math.max(...CANDIDATE_SCHEDULE.map((tier) => tier.rewardCents));
  assert.equal(highestPossibleDailyNetCents, 601);

  const pricesByDestinationLevel = Array.from({ length: 99 }, (_, index) => index + 2);
  assert.equal(pricesByDestinationLevel.length, 99);
  for (const destinationLevel of pricesByDestinationLevel) {
    const eligiblePlayerLevels = Array.from(
      { length: 101 - destinationLevel },
      (_, index) => destinationLevel + index,
    );
    const maximumEligibleReward = Math.max(...eligiblePlayerLevels.map((level) => {
      const tier = tierForLevel(level);
      return CANDIDATE_SCHEDULE.find((entry) => entry.min === tier.min).rewardCents;
    }));
    const landPriceCents = RECOVERY_DAYS * maximumEligibleReward;
    assert.equal(maximumEligibleReward, 601, `destination ${destinationLevel} must account for a level-100 upgrader`);
    assert.equal(landPriceCents, 27045, `destination ${destinationLevel} must cost at least 45 highest-tier task payouts`);
    assert.ok(landPriceCents / maximumEligibleReward >= RECOVERY_DAYS);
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
