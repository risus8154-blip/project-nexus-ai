/**
 * NEXUS Game Intelligence & Strategy Engine.
 *
 * Analyses only supplied, lawfully obtained knowledge (official docs, public/licensed
 * source code, public leaderboards, community research, and user-owned observations).
 * It does not fetch game internals, inspect private endpoints, bypass access controls,
 * or execute gameplay. It produces estimates and ranked plans, not guarantees.
 */

const TRUSTED_SOURCES = new Set([
  "official_docs",
  "official_api",
  "public_source_code",
  "licensed_dataset",
  "public_leaderboard",
  "community_research",
  "user_observation",
]);
const MAX_TEXT = 500;
const MAX_ITEMS = 5000;

function finite(value, fallback = null) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function cleanText(value, max = MAX_TEXT) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function validateEvidence(item) {
  if (!item || typeof item !== "object" || !TRUSTED_SOURCES.has(item.source)) return false;
  if (!cleanText(item.reference, 1000)) return false;
  const observed = Date.parse(item.observedAt || "");
  if (!Number.isFinite(observed) || observed > Date.now() || Date.now() - observed > 30 * 86400000) return false;
  if (item.licenseStatus && !["open", "licensed", "public", "user_owned", "official"].includes(item.licenseStatus)) return false;
  if (item.source === "public_source_code" && !["open", "licensed"].includes(item.licenseStatus)) return false;
  if (item.source === "licensed_dataset" && item.licenseStatus !== "licensed") return false;
  return true;
}

export function normalizeGameKnowledge(input = {}) {
  const mechanics = Array.isArray(input.mechanics) ? input.mechanics.slice(0, MAX_ITEMS) : [];
  const observations = Array.isArray(input.observations) ? input.observations.slice(0, MAX_ITEMS) : [];
  const evidence = Array.isArray(input.evidence) ? input.evidence.slice(0, MAX_ITEMS) : [];
  const acceptedEvidence = evidence.filter(validateEvidence);
  const evidenceById = new Map(acceptedEvidence.map(item => [item.id, item]));
  const evidenceIds = new Set(evidenceById.keys());
  const normalizedMechanics = mechanics.flatMap(item => {
    if (!item || typeof item !== "object" || !cleanText(item.id, 100) || !cleanText(item.name, 160)) return [];
    if (!evidenceIds.has(item.evidenceId)) return [];
    const minutes = finite(item.minutes);
    const xp = finite(item.xp, 0);
    const rewardValue = finite(item.rewardValue, 0);
    const costValue = finite(item.costValue, 0);
    const risk = finite(item.risk, 0);
    if (minutes === null || minutes <= 0 || xp < 0 || rewardValue < 0 || costValue < 0) return [];
    return [{
      id: cleanText(item.id, 100),
      name: cleanText(item.name, 160),
      category: cleanText(item.category, 80) || "other",
      minutes,
      xp,
      rewardValue,
      costValue,
      risk: clamp(risk, 0, 1),
      evidenceId: item.evidenceId,
      permitted: item.permitted === true && ["official_docs", "official_api"].includes(evidenceById.get(item.evidenceId)?.source),
      repeatable: item.repeatable === true,
    }];
  });
  const normalizedObservations = observations.flatMap(item => {
    if (!item || typeof item !== "object" || !evidenceIds.has(item.evidenceId)) return [];
    const sampleSize = finite(item.sampleSize, 0);
    const successRate = finite(item.successRate);
    if (sampleSize < 1 || successRate === null || successRate < 0 || successRate > 1) return [];
    return [{
      strategyId: cleanText(item.strategyId, 100),
      sampleSize: Math.floor(sampleSize),
      successRate,
      averageXp: Math.max(0, finite(item.averageXp, 0)),
      evidenceId: item.evidenceId,
    }];
  });
  return {
    gameId: cleanText(input.gameId, 120),
    mechanics: normalizedMechanics,
    observations: normalizedObservations,
    evidenceCount: acceptedEvidence.length,
    rejectedEvidenceCount: evidence.length - acceptedEvidence.length,
  };
}

export function rankGameStrategies(knowledge, {
  xpWeight = 0.7,
  rewardWeight = 0.3,
  costWeight = 0.25,
  riskWeight = 0.5,
  minimumConfidenceSamples = 5,
} = {}) {
  const mechanics = Array.isArray(knowledge?.mechanics) ? knowledge.mechanics : [];
  const observations = Array.isArray(knowledge?.observations) ? knowledge.observations : [];
  const validWeights = [xpWeight, rewardWeight, costWeight, riskWeight].every(value => Number.isFinite(value) && value >= 0);
  if (!validWeights || xpWeight + rewardWeight === 0) throw new TypeError("Strategy weights must be non-negative and progress/reward weight must be non-zero");
  const maxXpRate = Math.max(1, ...mechanics.map(item => item.xp / item.minutes));
  const maxRewardRate = Math.max(1, ...mechanics.map(item => item.rewardValue / item.minutes));
  const plans = mechanics.map(item => {
    const observation = observations.filter(row => row.strategyId === item.id);
    const sampleSize = observation.reduce((sum, row) => sum + row.sampleSize, 0);
    const weightedSuccess = sampleSize
      ? observation.reduce((sum, row) => sum + row.successRate * row.sampleSize, 0) / sampleSize
      : null;
    const xpRate = item.xp / item.minutes;
    const rewardRate = item.rewardValue / item.minutes;
    const normalizedProgress = xpRate / maxXpRate;
    const normalizedReward = rewardRate / maxRewardRate;
    const normalizedCost = item.costValue / Math.max(1, item.rewardValue + item.xp);
    const confidence = sampleSize >= minimumConfidenceSamples ? "medium" : "low";
    const observedSuccess = weightedSuccess ?? 0.5;
    const score = item.permitted
      ? (normalizedProgress * xpWeight + normalizedReward * rewardWeight)
        - normalizedCost * costWeight - item.risk * riskWeight
        + (observedSuccess - 0.5) * 0.2
      : Number.NEGATIVE_INFINITY;
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      permitted: item.permitted,
      minutes: item.minutes,
      estimatedXpPerHour: Math.round(xpRate * 60 * 100) / 100,
      estimatedRewardPerHour: Math.round(rewardRate * 60 * 100) / 100,
      costValue: item.costValue,
      risk: item.risk,
      observedSampleSize: sampleSize,
      observedSuccessRate: weightedSuccess,
      confidence,
      score: Number.isFinite(score) ? Math.round(score * 10000) / 10000 : null,
      recommendation: !item.permitted ? "blocked_not_verified_permitted"
        : item.risk >= 0.7 ? "high_risk_review"
        : normalizedCost > 1 ? "low_efficiency_review"
        : "candidate",
    };
  }).sort((a, b) => {
    if (a.permitted !== b.permitted) return a.permitted ? -1 : 1;
    return (b.score ?? -Infinity) - (a.score ?? -Infinity);
  });
  const permitted = plans.filter(plan => plan.permitted);
  return {
    gameId: cleanText(knowledge?.gameId, 120),
    generatedAt: new Date().toISOString(),
    evidenceCount: Math.max(0, finite(knowledge?.evidenceCount, 0)),
    rejectedEvidenceCount: Math.max(0, finite(knowledge?.rejectedEvidenceCount, 0)),
    plans,
    recommendedPlanId: permitted[0]?.id ?? null,
    skippedPlanIds: plans.filter(plan => !plan.permitted || plan.recommendation === "low_efficiency_review").map(plan => plan.id),
    limitations: [
      "Estimates depend on supplied evidence and may not reflect hidden or changing game mechanics.",
      "Public player statistics do not prove causation; sample size and selection bias matter.",
      "Only explicitly permitted gameplay options are eligible for recommendation.",
      "This engine does not inspect private game code, private player records, hidden endpoints, or anti-cheat internals.",
    ],
  };
}

export function compareStrategyScenarios(knowledge, scenarios = []) {
  if (!Array.isArray(scenarios) || scenarios.length > 100) throw new TypeError("At most 100 scenarios are supported");
  return scenarios.map((scenario, index) => {
    const steps = Array.isArray(scenario.steps) ? scenario.steps : [];
    const byId = new Map((knowledge?.mechanics || []).map(item => [item.id, item]));
    const selected = steps.map(id => byId.get(id)).filter(Boolean);
    const valid = selected.length === steps.length && selected.every(item => item.permitted);
    return {
      id: cleanText(scenario.id, 100) || `scenario-${index + 1}`,
      valid,
      reason: valid ? "permitted_steps_only" : "unknown_or_unpermitted_step",
      totalMinutes: valid ? selected.reduce((sum, item) => sum + item.minutes, 0) : null,
      totalXp: valid ? selected.reduce((sum, item) => sum + item.xp, 0) : null,
      totalRewardValue: valid ? selected.reduce((sum, item) => sum + item.rewardValue, 0) : null,
      totalCostValue: valid ? selected.reduce((sum, item) => sum + item.costValue, 0) : null,
    };
  });
}
