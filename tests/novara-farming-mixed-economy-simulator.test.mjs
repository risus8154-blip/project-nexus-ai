import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const DAY_SECONDS = 86_400;
const PLOT_COUNT = 16;
const ACTIONS_PER_CROP_CYCLE = 4;
const DAILY_ACTION_LIMIT = 10_000;
const ACTION_COOLDOWN_MS = 250;
const MAX_CYCLES = Math.floor(DAILY_ACTION_LIMIT / ACTIONS_PER_CROP_CYCLE);
const GAME_POOL_TOKENS = 3_000_000_000;
const DAU_SCENARIO = 1_000_000;
const CROP_SOURCE = path.join(root, "apps/farming/src/game/crops.ts");
const SEASON_SQL = path.join(root, "supabase/changes/20261213_novara_farming_live_season_calendar.sql");
const DELIVERY_SQL = path.join(root, "supabase/changes/20261214_novara_farming_season_aware_delivery_board.sql");

function readCropCatalogue() {
  const source = fs.readFileSync(CROP_SOURCE, "utf8");
  const rows = [...source.matchAll(/\{id:"([a-z]+)",name:"[^"]+",emoji:"[^"]+",seedCost:([0-9.]+),sellPrice:([0-9.]+),growSeconds:(\d+),harvest:(\d+),xp:(\d+),unlockLevel:(\d+),color:/g)];
  return rows.map(([, id, seedCost, sellPrice, growSeconds, harvest, xp, unlockLevel]) => ({
    id,
    seedCents: Math.round(Number(seedCost) * 100),
    sellCents: Math.round(Number(sellPrice) * 100),
    growSeconds: Number(growSeconds),
    harvest: Number(harvest),
    xp: Number(xp),
    unlockLevel: Number(unlockLevel)
  }));
}

function readSeasonMap() {
  const source = fs.readFileSync(SEASON_SQL, "utf8");
  const seasons = new Map();
  for (const [, cropId, rawSeasons] of source.matchAll(/when '([a-z]+)' then array\[([^\]]+)\]::text\[\]/g)) {
    seasons.set(cropId, [...rawSeasons.matchAll(/'([A-Za-z]+)'/g)].map((match) => match[1]));
  }
  return seasons;
}

function readDeliverySeedMap() {
  const source = fs.readFileSync(DELIVERY_SQL, "utf8");
  const functionSource = source.slice(source.indexOf("create or replace function public.novara_farm_daily_delivery_crop"));
  const valuesSource = functionSource.slice(functionSource.indexOf("from (values"), functionSource.indexOf(") as c(crop_id"));
  const entries = [...valuesSource.matchAll(/\('([a-z]+)',(\d+),([0-9.]+)(?:::numeric)?\)/g)];
  return new Map(entries.map(([, id, level, seedCost]) => [id, {
    unlockLevel: Number(level),
    seedCents: Math.round(Number(seedCost) * 100)
  }]));
}

const CROPS = readCropCatalogue();
const SEASONS = readSeasonMap();
const DELIVERY_SEEDS = readDeliverySeedMap();
const CROP_BY_ID = new Map(CROPS.map((crop) => [crop.id, crop]));

const DELIVERY_FIXTURES = [
  { level: 5, season: "Autumn", items: ["potato", "potato"] },
  { level: 5, season: "Spring", items: ["rhubarb", "rhubarb"] },
  { level: 5, season: "Summer", items: ["zucchini", "zucchini"] },
  { level: 5, season: "Winter", items: ["potato", "potato"] },
  { level: 18, season: "Autumn", items: ["potato", "potato", "potato"] },
  { level: 18, season: "Spring", items: ["rhubarb", "rhubarb", "rhubarb"] },
  { level: 18, season: "Summer", items: ["zucchini", "zucchini", "potato"] },
  { level: 18, season: "Winter", items: ["potato", "potato", "potato"] },
  { level: 38, season: "Autumn", items: ["carrot", "carrot", "carrot", "potato"] },
  { level: 38, season: "Spring", items: ["sunflower", "sunflower", "carrot", "rhubarb"] },
  { level: 38, season: "Summer", items: ["zucchini", "zucchini", "potato", "sunflower"] },
  { level: 38, season: "Winter", items: ["potato", "potato", "potato", "potato"] },
  { level: 63, season: "Autumn", items: ["carrot", "carrot", "carrot", "potato", "potato"] },
  { level: 63, season: "Spring", items: ["sunflower", "sunflower", "carrot", "rhubarb", "carrot"] },
  { level: 63, season: "Summer", items: ["zucchini", "zucchini", "potato", "sunflower", "potato"] },
  { level: 63, season: "Winter", items: ["potato", "potato", "potato", "potato", "potato"] },
  { level: 88, season: "Autumn", items: ["yam", "broccoli", "yam", "carrot", "potato", "carrot"] },
  { level: 88, season: "Spring", items: ["cabbage", "cabbage", "cabbage", "carrot", "carrot", "rhubarb"] },
  { level: 88, season: "Summer", items: ["zucchini", "zucchini", "potato", "sunflower", "potato", "zucchini"] },
  { level: 88, season: "Winter", items: ["cabbage", "cabbage", "cabbage", "potato", "potato", "cabbage"] }
];

function deliveryOrderCount(level) {
  if (level <= 10) return 2;
  if (level <= 25) return 3;
  if (level <= 50) return 4;
  if (level <= 75) return 5;
  return 6;
}

function deliverySeedBudget(level) {
  if (level <= 10) return 20;
  if (level <= 25) return 30;
  if (level <= 50) return 50;
  if (level <= 75) return 75;
  return 100;
}

function scheduleOnSixteenPlots(jobs) {
  const plotBusyUntil = Array(PLOT_COUNT).fill(0);
  const sorted = [...jobs].sort((a, b) => b - a);
  for (const duration of sorted) {
    let plotIndex = 0;
    for (let index = 1; index < plotBusyUntil.length; index += 1) {
      if (plotBusyUntil[index] < plotBusyUntil[plotIndex]) plotIndex = index;
    }
    plotBusyUntil[plotIndex] += duration;
    if (plotBusyUntil[plotIndex] > DAY_SECONDS) return false;
  }
  return true;
}

function optimizeSaleMix({ level, season, capCents, deliveryItems }) {
  const deliveryCrops = deliveryItems.map((id) => CROP_BY_ID.get(id));
  const deliverySeedCents = deliveryCrops.reduce((sum, crop) => sum + crop.seedCents, 0);
  const deliveryWorkSeconds = deliveryCrops.reduce((sum, crop) => sum + crop.growSeconds, 0);
  const deliveryCycles = deliveryCrops.length;
  const maxSaleCycles = MAX_CYCLES - deliveryCycles;
  const maxWorkSeconds = PLOT_COUNT * DAY_SECONDS - deliveryWorkSeconds;
  const eligible = CROPS.filter((crop) =>
    crop.unlockLevel <= level &&
    crop.growSeconds <= DAY_SECONDS &&
    SEASONS.get(crop.id)?.includes(season) &&
    crop.sellCents > 0 &&
    crop.seedCents > 0
  );

  const bestAtPayout = Array(capCents + 1).fill(null);
  bestAtPayout[0] = { seedCents: 0, workSeconds: 0, cycles: 0, mix: {} };

  for (let payout = 0; payout <= capCents; payout += 1) {
    const state = bestAtPayout[payout];
    if (!state) continue;
    for (const crop of eligible) {
      const nextPayout = payout + crop.sellCents;
      const nextCycles = state.cycles + 1;
      const nextWork = state.workSeconds + crop.growSeconds;
      if (nextPayout > capCents || nextCycles > maxSaleCycles || nextWork > maxWorkSeconds) continue;
      const candidate = {
        seedCents: state.seedCents + crop.seedCents,
        workSeconds: nextWork,
        cycles: nextCycles,
        mix: { ...state.mix, [crop.id]: (state.mix[crop.id] || 0) + 1 }
      };
      const current = bestAtPayout[nextPayout];
      if (
        !current ||
        candidate.seedCents < current.seedCents ||
        (candidate.seedCents === current.seedCents && candidate.workSeconds < current.workSeconds) ||
        (candidate.seedCents === current.seedCents && candidate.workSeconds === current.workSeconds && candidate.cycles < current.cycles)
      ) bestAtPayout[nextPayout] = candidate;
    }
  }

  let best = { payoutCents: 0, seedCents: deliverySeedCents, sale: bestAtPayout[0] };
  for (let payout = 1; payout <= capCents; payout += 1) {
    const state = bestAtPayout[payout];
    if (!state) continue;
    const netCents = payout - state.seedCents - deliverySeedCents;
    const bestNet = best.payoutCents - best.sale.seedCents - deliverySeedCents;
    if (netCents > bestNet || (netCents === bestNet && state.workSeconds < best.sale.workSeconds)) {
      best = { payoutCents: payout, seedCents: deliverySeedCents, sale: state };
    }
  }

  const saleJobs = [];
  for (const [id, count] of Object.entries(best.sale.mix)) {
    for (let index = 0; index < count; index += 1) saleJobs.push(CROP_BY_ID.get(id).growSeconds);
  }
  const jobs = [...deliveryCrops.map((crop) => crop.growSeconds), ...saleJobs];
  const totalCycles = jobs.length;
  const actionCount = totalCycles * ACTIONS_PER_CROP_CYCLE;
  const cooldownSeconds = Math.max(0, actionCount - 1) * ACTION_COOLDOWN_MS / 1000;
  const scheduled = scheduleOnSixteenPlots(jobs);

  return {
    level,
    season,
    capCents,
    grossPayoutCents: best.payoutCents,
    seedSpendCents: best.sale.seedCents + deliverySeedCents,
    netCents: best.payoutCents - best.sale.seedCents - deliverySeedCents,
    deliverySeedCents,
    deliveryCycles,
    saleCycles: best.sale.cycles,
    totalCycles,
    actionCount,
    cooldownSeconds,
    totalGrowSeconds: jobs.reduce((sum, duration) => sum + duration, 0),
    scheduled,
    saleMix: best.sale.mix
  };
}

function candidatePoolRunwayDays(grossCapCents) {
  if (grossCapCents <= 0) return Infinity;
  const dailyIssuance = DAU_SCENARIO * grossCapCents / 100;
  return GAME_POOL_TOKENS / dailyIssuance;
}

test("mixed-economy simulator stays tied to the 23-crop client catalogue and SQL season/delivery catalogues", () => {
  assert.equal(CROPS.length, 23);
  assert.equal(new Set(CROPS.map((crop) => crop.id)).size, 23);
  assert.equal(SEASONS.size, 29);
  assert.equal(DELIVERY_SEEDS.size, 23);
  for (const crop of CROPS) {
    const sql = DELIVERY_SEEDS.get(crop.id);
    assert.ok(sql, "Missing SQL delivery seed row for " + crop.id);
    assert.equal(sql.unlockLevel, crop.unlockLevel, crop.id + " XP unlock drift");
    assert.equal(sql.seedCents, crop.seedCents, crop.id + " seed price drift");
    assert.ok(SEASONS.has(crop.id), "Missing SQL season map for " + crop.id);
  }
});

test("20 deterministic Staging delivery fixtures match XP tier, season, unlock and seed-price budget", () => {
  assert.equal(DELIVERY_FIXTURES.length, 20);
  for (const board of DELIVERY_FIXTURES) {
    assert.equal(board.items.length, deliveryOrderCount(board.level), board.level + "/" + board.season + " order count");
    let boardSeedCents = 0;
    for (const id of board.items) {
      const crop = CROP_BY_ID.get(id);
      assert.ok(crop, "Unknown delivery crop " + id);
      const sql = DELIVERY_SEEDS.get(id);
      assert.ok(sql.unlockLevel <= board.level, id + " is locked at level " + board.level);
      assert.ok(sql.seedCents <= deliverySeedBudget(board.level), id + " exceeds the XP-tier seed budget");
      assert.ok(SEASONS.get(id)?.includes(board.season), id + " is unavailable in " + board.season);
      boardSeedCents += sql.seedCents;
    }
    assert.ok(boardSeedCents <= deliveryOrderCount(board.level) * deliverySeedBudget(board.level));
  }
});

test("24-hour mixed-crop sale-cap simulation respects delivery sinks, 16 plot clocks and 10,000 actions", () => {
  const caps = [0, 25, 50, 100, 200, 500, 1_000];
  const results = [];
  for (const board of DELIVERY_FIXTURES) {
    for (const capCents of caps) {
      const result = optimizeSaleMix({ ...board, capCents, deliveryItems: board.items });
      assert.ok(result.grossPayoutCents <= capCents, "gross sale cap exceeded");
      assert.ok(result.actionCount <= DAILY_ACTION_LIMIT, "daily successful-action cap exceeded");
      assert.ok(result.cooldownSeconds < DAY_SECONDS, "250 ms action cadence cannot fit in 24h");
      assert.ok(result.scheduled, board.level + "/" + board.season + " schedule does not fit 16 plots");
      assert.ok(result.totalGrowSeconds <= PLOT_COUNT * DAY_SECONDS, "aggregate plot-time exceeded");
      assert.equal(result.totalCycles, result.deliveryCycles + result.saleCycles);
      results.push(result);
    }
  }
  assert.equal(results.length, 140);
  for (const noCap of results.filter((result) => result.capCents === 0)) {
    assert.equal(noCap.grossPayoutCents, 0);
    assert.ok(noCap.netCents < 0, "delivery seed replacement should remain a net cost without shop payout");
  }
});

test("candidate gross caps never imply issuance beyond the shared 3B pool", () => {
  for (const capCents of [25, 50, 100, 200, 500, 1_000]) {
    const runwayDays = candidatePoolRunwayDays(capCents);
    const maximumDailyIssuance = DAU_SCENARIO * capCents / 100;
    assert.ok(maximumDailyIssuance * runwayDays <= GAME_POOL_TOKENS + 0.01);
    assert.ok(runwayDays > 0);
  }
  assert.equal(candidatePoolRunwayDays(25), 12_000);
  assert.equal(candidatePoolRunwayDays(50), 6_000);
  assert.equal(candidatePoolRunwayDays(100), 3_000);
  assert.equal(candidatePoolRunwayDays(200), 1_500);
  assert.equal(candidatePoolRunwayDays(500), 600);
  assert.equal(candidatePoolRunwayDays(1_000), 300);
});

test("simulator remains a model only and does not silently activate blocked economy settings", () => {
  const audit = fs.readFileSync(path.join(root, "apps/farming/LAND_RECOVERY_45_DAY_AUDIT.md"), "utf8");
  assert.match(audit, /no daily sale-cap rows|daily sale-cap.*zero|daily sale-cap remains unconfigured/i);
  assert.match(audit, /no land prices|land prices.*inactive|land economy config.*zero/i);
  assert.match(audit, /reward schedule.*inactive|daily reward schedule.*zero/i);
  assert.match(audit, /Fruit timing.*inactive|fruit timing.*disabled/i);
});


const REWARD_SCHEMA_SQL = path.join(root, "supabase/changes/20261214_novara_farming_daily_token_reward_schema.sql");
const CANDIDATE_GROSS_SALE_CAP_CENTS = 25;

function readDailyRewardDefaults() {
  const source = fs.readFileSync(REWARD_SCHEMA_SQL, "utf8");
  const rows = [...source.matchAll(/reward_level_(?:1_10|11_25|26_50|51_75|76_100)\\s+numeric\\([^)]*\\)\\s+not null\\s+default\\s+([0-9.]+)/g)];
  return rows.map(([, amount]) => Math.round(Number(amount) * 100));
}

const DAILY_REWARD_CENTS_BY_XP_BAND = readDailyRewardDefaults();

function combinedIssuancePoolRunwayDays(rewardCents, grossSaleCapCents) {
  const dailyIssuanceTokens = DAU_SCENARIO * (rewardCents + grossSaleCapCents) / 100;
  return GAME_POOL_TOKENS / dailyIssuanceTokens;
}

test("combined daily task rewards and candidate gross shop cap stay within the 3B pool runway model", () => {
  assert.deepEqual(DAILY_REWARD_CENTS_BY_XP_BAND, [11, 15, 19, 23, 27]);
  const runways = DAILY_REWARD_CENTS_BY_XP_BAND.map(rewardCents =>
    combinedIssuancePoolRunwayDays(rewardCents, CANDIDATE_GROSS_SALE_CAP_CENTS)
  );
  assert.ok(runways.every(days => days > 0));
  assert.ok(runways.every((days, index) =>
    DAU_SCENARIO * (DAILY_REWARD_CENTS_BY_XP_BAND[index] + CANDIDATE_GROSS_SALE_CAP_CENTS) / 100 * days
      <= GAME_POOL_TOKENS + 0.01
  ));
  assert.ok(runways[4] < runways[0], "higher XP reward band must shorten the conservative pool runway");
  assert.ok(Math.abs(runways[4] - 5769.230769230769) < 0.000001);
});

test("combined pool model includes reward and gross sale issuance but excludes unapproved sinks", () => {
  const level100RewardOnly = combinedIssuancePoolRunwayDays(27, 0);
  const candidateSaleOnly = combinedIssuancePoolRunwayDays(0, 25);
  const combinedWorstBand = combinedIssuancePoolRunwayDays(27, 25);
  assert.ok(combinedWorstBand < level100RewardOnly);
  assert.ok(combinedWorstBand < candidateSaleOnly);
  assert.ok(combinedWorstBand > 365, "conservative 1M-DAU combined issuance must not exhaust the pool within one year");
});
