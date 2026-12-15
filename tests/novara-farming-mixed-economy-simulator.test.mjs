import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const cropSource = readFileSync(new URL("apps/farming/src/game/crops.ts", root), "utf8");
const seasonSource = readFileSync(new URL("supabase/changes/20261213_novara_farming_live_season_calendar.sql", root), "utf8");
const deliverySource = readFileSync(new URL("supabase/changes/20261214_novara_farming_delivery_seed_budget.sql", root), "utf8");
const rateSource = readFileSync(new URL("supabase/changes/20261214_novara_farming_field_action_rate_limit.sql", root), "utf8");
const saleGuardSource = readFileSync(new URL("supabase/changes/20261214_novara_farming_timing_sale_cap_guard.sql", root), "utf8");
const saleLedgerSource = readFileSync(new URL("supabase/changes/20261214_novara_farming_sale_ledger_classification.sql", root), "utf8");
const saleBaseSource = readFileSync(new URL("supabase/changes/20261213_novara_farming_fixed_shop_sales.sql", root), "utf8");

const DAY_SECONDS = 24 * 60 * 60;
const PLOT_COUNT = 16;
const FIELD_ACTIONS_PER_CYCLE = 4;
const DAILY_FIELD_ACTION_LIMIT = 10_000;
const MAX_CYCLES = Math.floor(DAILY_FIELD_ACTION_LIMIT / FIELD_ACTIONS_PER_CYCLE);
const XP_DAILY_CAP = 25;
const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
const CANDIDATE_CAPS = [0.25, 0.5, 1, 2, 5, 10];
const REPRESENTATIVE_LEVELS = [1, 2, 18, 38, 63, 88];

// Read-only Staging sample: user 100001, UTC task day 2026-12-14.
// The delivery RPC is deterministic for user/day/order; these are its actual
// returned crops and XP rewards for one synthetic ID at five progression bands.
const DELIVERY_FIXTURE = {
  "1|Spring": [{ crop: "rhubarb", xp: 1 }, { crop: "rhubarb", xp: 1 }],
  "1|Summer": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "1|Autumn": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "1|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "2|Spring": [{ crop: "rhubarb", xp: 1 }, { crop: "rhubarb", xp: 1 }],
  "2|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }],
  "2|Autumn": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "2|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "5|Spring": [{ crop: "rhubarb", xp: 1 }, { crop: "rhubarb", xp: 1 }],
  "5|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }],
  "5|Autumn": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "5|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "18|Spring": [{ crop: "rhubarb", xp: 1 }, { crop: "rhubarb", xp: 1 }, { crop: "rhubarb", xp: 2 }],
  "18|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }, { crop: "potato", xp: 2 }],
  "18|Autumn": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 2 }],
  "18|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 2 }],
  "38|Spring": [{ crop: "sunflower", xp: 1 }, { crop: "sunflower", xp: 1 }, { crop: "carrot", xp: 2 }, { crop: "rhubarb", xp: 1 }],
  "38|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }, { crop: "potato", xp: 2 }, { crop: "sunflower", xp: 1 }],
  "38|Autumn": [{ crop: "carrot", xp: 1 }, { crop: "carrot", xp: 1 }, { crop: "carrot", xp: 2 }, { crop: "potato", xp: 1 }],
  "38|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 2 }, { crop: "potato", xp: 1 }],
  "63|Spring": [{ crop: "sunflower", xp: 1 }, { crop: "sunflower", xp: 1 }, { crop: "carrot", xp: 2 }, { crop: "rhubarb", xp: 1 }, { crop: "carrot", xp: 1 }],
  "63|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }, { crop: "potato", xp: 2 }, { crop: "sunflower", xp: 1 }, { crop: "potato", xp: 1 }],
  "63|Autumn": [{ crop: "carrot", xp: 1 }, { crop: "carrot", xp: 1 }, { crop: "carrot", xp: 2 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "63|Winter": [{ crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 2 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }],
  "88|Spring": [{ crop: "cabbage", xp: 1 }, { crop: "cabbage", xp: 1 }, { crop: "cabbage", xp: 2 }, { crop: "carrot", xp: 1 }, { crop: "carrot", xp: 1 }, { crop: "rhubarb", xp: 2 }],
  "88|Summer": [{ crop: "zucchini", xp: 1 }, { crop: "zucchini", xp: 1 }, { crop: "potato", xp: 2 }, { crop: "sunflower", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "zucchini", xp: 2 }],
  "88|Autumn": [{ crop: "yam", xp: 1 }, { crop: "broccoli", xp: 1 }, { crop: "yam", xp: 2 }, { crop: "carrot", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "carrot", xp: 2 }],
  "88|Winter": [{ crop: "cabbage", xp: 1 }, { crop: "cabbage", xp: 1 }, { crop: "cabbage", xp: 2 }, { crop: "potato", xp: 1 }, { crop: "potato", xp: 1 }, { crop: "cabbage", xp: 2 }],
};

function moneyCents(value) {
  return Math.round(Number(value) * 100);
}

function parseCrops() {
  const rows = [...cropSource.matchAll(/\{id:"([^"]+)",name:"[^"]+",emoji:"[^"]+",seedCost:([\d.]+),sellPrice:([\d.]+),growSeconds:(\d+),harvest:(\d+),xp:(\d+),unlockLevel:(\d+),/g)];
  assert.equal(rows.length, 23, "simulator must stay aligned with all 23 field crops");
  return rows.map((row) => ({
    id: row[1],
    seedCents: moneyCents(row[2]),
    saleCents: moneyCents(row[3]),
    growSeconds: Number(row[4]),
    harvest: Number(row[5]),
    harvestXp: Number(row[6]),
    unlockLevel: Number(row[7]),
  }));
}

function parseSeasons() {
  const result = new Map();
  for (const match of seasonSource.matchAll(/when '([^']+)' then array\[([^\]]+)\]::text\[\]/g)) {
    const values = [...match[2].matchAll(/'([^']+)'/g)].map((value) => value[1]);
    result.set(match[1], values);
  }
  return result;
}

function parseDeliverySeedRules() {
  const rows = [...deliverySource.matchAll(/\('([^']+)',(\d+),([\d.]+)(?:::numeric)?\)/g)];
  return new Map(rows.map((row) => [row[1], {
    unlockLevel: Number(row[2]),
    seedCents: moneyCents(row[3]),
  }]));
}

const CROPS = parseCrops();
const CROP_BY_ID = new Map(CROPS.map((crop) => [crop.id, crop]));
const CROP_SEASONS = parseSeasons();
const DELIVERY_RULES = parseDeliverySeedRules();

function orderCount(level) {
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

function eligibleCrops(level, season) {
  return CROPS.filter((crop) => crop.unlockLevel <= level
    && CROP_SEASONS.get(crop.id)?.includes(season)
    && crop.growSeconds <= DAY_SECONDS);
}

function packAcrossPlots(counts) {
  const loads = Array(PLOT_COUNT).fill(0);
  const durations = [];
  for (const [cropId, count] of Object.entries(counts)) {
    const crop = CROP_BY_ID.get(cropId);
    for (let index = 0; index < count; index += 1) durations.push(crop.growSeconds);
  }
  durations.sort((a, b) => b - a);
  for (const duration of durations) {
    let target = -1;
    for (let index = 0; index < loads.length; index += 1) {
      if (loads[index] + duration <= DAY_SECONDS
        && (target === -1 || loads[index] < loads[target])) target = index;
    }
    if (target === -1) return false;
    loads[target] += duration;
  }
  return true;
}

function reconstructSales(state) {
  const counts = {};
  for (let cursor = state; cursor?.previous; cursor = cursor.previous) {
    counts[cursor.cropId] = (counts[cursor.cropId] ?? 0) + 1;
  }
  return counts;
}

function optimizeSales(crops, capCents, mandatoryDeliveryCounts) {
  const mandatoryCycles = Object.values(mandatoryDeliveryCounts).reduce((sum, count) => sum + count, 0);
  const maxPayout = capCents;
  const dp = Array(maxPayout + 1).fill(null);
  dp[0] = { payout: 0, seedCents: 0, growSeconds: 0, cycles: 0, previous: null, cropId: null };

  for (const crop of crops) {
    if (crop.saleCents <= 0 || crop.saleCents > maxPayout) continue;
    for (let payout = crop.saleCents; payout <= maxPayout; payout += 1) {
      const previous = dp[payout - crop.saleCents];
      if (!previous || previous.cycles + mandatoryCycles + 1 > MAX_CYCLES) continue;
      const candidate = {
        payout,
        seedCents: previous.seedCents + crop.seedCents,
        growSeconds: previous.growSeconds + crop.growSeconds,
        cycles: previous.cycles + 1,
        previous,
        cropId: crop.id,
      };
      const current = dp[payout];
      if (!current
        || candidate.seedCents < current.seedCents
        || (candidate.seedCents === current.seedCents && candidate.growSeconds < current.growSeconds)
        || (candidate.seedCents === current.seedCents && candidate.growSeconds === current.growSeconds && candidate.cycles < current.cycles)) {
        dp[payout] = candidate;
      }
    }
  }

  let best = null;
  for (const state of dp) {
    if (!state) continue;
    const saleCounts = reconstructSales(state);
    const counts = { ...mandatoryDeliveryCounts };
    for (const [cropId, count] of Object.entries(saleCounts)) counts[cropId] = (counts[cropId] ?? 0) + count;
    const totalCycles = mandatoryCycles + state.cycles;
    const totalSeedCents = state.seedCents + Object.entries(mandatoryDeliveryCounts)
      .reduce((sum, [cropId, count]) => sum + CROP_BY_ID.get(cropId).seedCents * count, 0);
    if (totalCycles > MAX_CYCLES || !packAcrossPlots(counts)) continue;
    const candidate = {
      payoutCents: state.payout,
      seedCents: totalSeedCents,
      netCents: state.payout - totalSeedCents,
      totalCycles,
      counts,
      saleCounts,
    };
    if (!best
      || candidate.netCents > best.netCents
      || (candidate.netCents === best.netCents && candidate.seedCents < best.seedCents)
      || (candidate.netCents === best.netCents && candidate.seedCents === best.seedCents && candidate.totalCycles < best.totalCycles)) best = candidate;
  }
  return best;
}

function simulateScenario(level, season, deliveries, cap) {
  const eligible = eligibleCrops(level, season);
  const mandatoryDeliveryCounts = {};
  let deliveryXp = 0;
  for (const order of deliveries) {
    const crop = CROP_BY_ID.get(order.crop);
    const deliveryRule = DELIVERY_RULES.get(order.crop);
    assert.ok(crop && deliveryRule, `unknown delivery crop: ${order.crop}`);
    assert.ok(crop.unlockLevel <= level && deliveryRule.unlockLevel <= level, `locked delivery crop: ${order.crop}`);
    assert.ok(CROP_SEASONS.get(order.crop)?.includes(season), `out-of-season delivery crop: ${order.crop}`);
    assert.ok(deliveryRule.seedCents <= deliverySeedBudget(level), `delivery exceeds XP-band seed budget: ${order.crop}`);
    assert.ok(crop.growSeconds <= DAY_SECONDS, `delivery crop cannot mature in 24 hours: ${order.crop}`);
    mandatoryDeliveryCounts[order.crop] = (mandatoryDeliveryCounts[order.crop] ?? 0) + 1;
    deliveryXp += order.xp;
  }

  const result = cap === null
    ? {
      payoutCents: 0,
      seedCents: Object.entries(mandatoryDeliveryCounts)
        .reduce((sum, [cropId, count]) => sum + CROP_BY_ID.get(cropId).seedCents * count, 0),
      netCents: -Object.entries(mandatoryDeliveryCounts)
        .reduce((sum, [cropId, count]) => sum + CROP_BY_ID.get(cropId).seedCents * count, 0),
      totalCycles: deliveries.length,
      counts: { ...mandatoryDeliveryCounts },
      saleCounts: {},
    }
    : optimizeSales(eligible, moneyCents(cap), mandatoryDeliveryCounts);

  assert.ok(result, `no feasible crop schedule for level ${level}, ${season}, cap ${cap}`);
  assert.ok(result.totalCycles * FIELD_ACTIONS_PER_CYCLE <= DAILY_FIELD_ACTION_LIMIT);
  assert.ok(packAcrossPlots(result.counts));

  const rawXp = Object.entries(result.counts)
    .reduce((sum, [cropId, count]) => sum + count * (2 + CROP_BY_ID.get(cropId).harvestXp), 0)
    + deliveryXp + 3;
  const fieldActions = result.totalCycles * FIELD_ACTIONS_PER_CYCLE;
  const minimumCooldownSeconds = Math.max(0, fieldActions - 1) * 0.25;
  return {
    level,
    season,
    cap,
    payoutCents: result.payoutCents,
    seedCents: result.seedCents,
    netCents: result.netCents,
    totalCycles: result.totalCycles,
    fieldActions,
    deliveryOrders: deliveries.length,
    xpAwarded: Math.min(XP_DAILY_CAP, rawXp),
    minimumCooldownSeconds,
    counts: result.counts,
    saleCounts: result.saleCounts,
  };
}

test("mixed-crop simulator stays synchronized with the server crop, season, and delivery catalogues", () => {
  assert.equal(CROPS.length, 23);
  assert.equal(CROP_SEASONS.size, 29, "field crop and fruit season entries remain present");
  assert.equal(DELIVERY_RULES.size, 23);
  for (const crop of CROPS) {
    assert.deepEqual(CROP_SEASONS.get(crop.id)?.length > 0, true, `missing season for ${crop.id}`);
    assert.equal(DELIVERY_RULES.get(crop.id).unlockLevel, crop.unlockLevel, `unlock drift for ${crop.id}`);
    assert.equal(DELIVERY_RULES.get(crop.id).seedCents, crop.seedCents, `seed-price drift for ${crop.id}`);
  }
});

test("24 representative deterministic Staging delivery boards produce feasible mixed-crop 24-hour schedules", () => {
  let scenarioCount = 0;
  for (const level of REPRESENTATIVE_LEVELS) {
    for (const season of SEASONS) {
      const deliveries = DELIVERY_FIXTURE[`${level}|${season}`];
      assert.ok(deliveries, `missing Staging fixture for level ${level}, ${season}`);
      assert.equal(deliveries.length, orderCount(level));
      const disabled = simulateScenario(level, season, deliveries, null);
      assert.equal(disabled.payoutCents, 0, "no active cap means no direct-shop issuance");
      for (const cap of CANDIDATE_CAPS) {
        const result = simulateScenario(level, season, deliveries, cap);
        assert.ok(result.fieldActions <= DAILY_FIELD_ACTION_LIMIT);
        assert.ok(result.minimumCooldownSeconds < DAY_SECONDS);
        assert.ok(result.totalCycles <= MAX_CYCLES);
        scenarioCount += 1;
      }
    }
  }
  assert.equal(scenarioCount, 144);
});

test("delivery board inputs are mandatory inventory sinks and are not counted as shop sales", () => {
  const deliveries = DELIVERY_FIXTURE["88|Winter"];
  const result = simulateScenario(88, "Winter", deliveries, 10);
  assert.equal(result.deliveryOrders, 6);
  assert.equal(result.counts.cabbage, 4 + (result.saleCounts.cabbage ?? 0));
  assert.equal(result.counts.potato, 2 + (result.saleCounts.potato ?? 0));
  assert.equal(result.payoutCents, 998);
  assert.equal(result.netCents, -92);
});

test("sale cap and shared-pool assumptions match the fail-closed Staging RPC", () => {
  assert.match(saleGuardSource, /daily_sale_cap_not_configured/i);
  assert.match(saleGuardSource, /daily_sale_limit_reached/i);
  assert.match(saleLedgerSource, /farm_shop_sale/i);
  assert.match(saleBaseSource, /shop_token_pool_unavailable/i);
  assert.match(rateSource, /interval '250 milliseconds'/i);
  assert.match(rateSource, /action_count between 0 and 10000/i);
  assert.equal(3_000_000_000 / (1_000_000 * 10), 300, "3B pool lasts 300 days at 1M DAU and 10 NOVARA/player/day");
});


test("no candidate sale cap certifies positive net earnings across every sampled XP band and season", () => {
  const negativeBoardsByCap = new Map(CANDIDATE_CAPS.map((cap) => [cap, 0]));
  let boardCount = 0;

  for (const level of REPRESENTATIVE_LEVELS) {
    for (const season of SEASONS) {
      const deliveries = DELIVERY_FIXTURE[`${level}|${season}`];
      assert.ok(deliveries, `missing delivery fixture for level ${level}, ${season}`);
      boardCount += 1;

      for (const cap of CANDIDATE_CAPS) {
        const result = simulateScenario(level, season, deliveries, cap);
        if (result.netCents < 0) {
          negativeBoardsByCap.set(cap, negativeBoardsByCap.get(cap) + 1);
        }
      }
    }
  }

  assert.equal(boardCount, 24, "coverage must include six XP levels across four seasons");
  for (const [cap, negativeCount] of negativeBoardsByCap) {
    assert.ok(
      negativeCount > 0,
      `cap ${cap} unexpectedly makes every sampled board non-negative; re-audit the 45-day economy before activation`
    );
  }

  const highLevelWinter = simulateScenario(88, "Winter", DELIVERY_FIXTURE["88|Winter"], 10);
  assert.equal(highLevelWinter.netCents, -92,
    "the level-88 Winter delivery board must retain its documented -0.92 NOVARA net at a 10 NOVARA gross cap");
});


test("task-only land recovery remains negative after mandatory delivery seed replacement costs", () => {
  const dailyRewardByLevel = (level) => level <= 10 ? 11
    : level <= 25 ? 15
      : level <= 50 ? 19
        : level <= 75 ? 23 : 27; // integer cents; matches the inactive reward schedule
  let boardCount = 0;
  const negativeByBand = new Map();

  for (const [key, deliveries] of Object.entries(DELIVERY_FIXTURE)) {
    const [levelText, season] = key.split("|");
    const level = Number(levelText);
    const mandatorySeedCents = deliveries.reduce((sum, order) => {
      const crop = CROP_BY_ID.get(order.crop);
      assert.ok(crop, `unknown mandatory delivery crop ${order.crop}`);
      return sum + crop.seedCents;
    }, 0);
    const taskRewardCents = dailyRewardByLevel(level);
    const taskOnlyNetCents = taskRewardCents - mandatorySeedCents;
    const band = level <= 10 ? "1-10"
      : level <= 25 ? "11-25"
        : level <= 50 ? "26-50"
          : level <= 75 ? "51-75" : "76-100";

    boardCount += 1;
    negativeByBand.set(band, (negativeByBand.get(band) ?? 0) + (taskOnlyNetCents < 0 ? 1 : 0));
    assert.ok(
      taskOnlyNetCents < 0,
      `level ${level} ${season}: task reward ${taskRewardCents} cents must cover mandatory delivery seed replacement ${mandatorySeedCents} cents before a land-recovery schedule can be certified`
    );
  }

  assert.equal(boardCount, 28, "fixture coverage includes six representative levels, with four additional level-5 checks");
  assert.deepEqual([...negativeByBand.entries()], [
    ["1-10", 12],
    ["11-25", 4],
    ["26-50", 4],
    ["51-75", 4],
    ["76-100", 4],
  ]);
  // Deliberately excludes shop-sale proceeds and player-to-player market transfers:
  // the land-recovery contract defines this as task-only net earnings.
});
