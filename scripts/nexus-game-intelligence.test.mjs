import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGameKnowledge, rankGameStrategies, compareStrategyScenarios } from "./nexus-game-intelligence.mjs";

const now = new Date().toISOString();
const sample = () => normalizeGameKnowledge({
  gameId: "sample-game",
  evidence: [
    { id: "official", source: "official_docs", reference: "https://example.com/rules", observedAt: now, licenseStatus: "official" },
    { id: "stats", source: "public_leaderboard", reference: "https://example.com/leaderboard", observedAt: now, licenseStatus: "public" },
    { id: "private", source: "private_endpoint", reference: "https://example.com/private", observedAt: now }
  ],
  mechanics: [
    { id: "quest", name: "Daily quest", minutes: 10, xp: 100, rewardValue: 20, costValue: 0, risk: 0.05, permitted: true, evidenceId: "official" },
    { id: "grind", name: "Long grind", minutes: 60, xp: 300, rewardValue: 10, costValue: 2, risk: 0.1, permitted: true, evidenceId: "official" },
    { id: "exploit", name: "Unverified exploit", minutes: 1, xp: 9999, rewardValue: 999, permitted: false, evidenceId: "official" },
    { id: "unknown", name: "No evidence", minutes: 1, xp: 1000, permitted: true, evidenceId: "private" }
  ],
  observations: [
    { strategyId: "quest", sampleSize: 20, successRate: 0.9, averageXp: 100, evidenceId: "stats" }
  ]
});

test("accepts only recognized, traceable evidence and evidence-backed mechanics", () => {
  const knowledge = sample();
  assert.equal(knowledge.evidenceCount, 2);
  assert.equal(knowledge.rejectedEvidenceCount, 1);
  assert.deepEqual(knowledge.mechanics.map(item => item.id), ["quest", "grind", "exploit"]);
});

test("ranks permitted progression and never recommends unpermitted exploit", () => {
  const result = rankGameStrategies(sample());
  assert.equal(result.recommendedPlanId, "quest");
  assert.equal(result.plans.find(item => item.id === "exploit").score, null);
  assert.equal(result.plans.find(item => item.id === "exploit").recommendation, "blocked_not_verified_permitted");
  assert.equal(result.plans.find(item => item.id === "quest").confidence, "medium");
});

test("scenario comparison totals only known permitted steps", () => {
  const result = compareStrategyScenarios(sample(), [
    { id: "valid", steps: ["quest", "grind"] },
    { id: "blocked", steps: ["quest", "exploit"] },
    { id: "unknown", steps: ["missing"] }
  ]);
  assert.deepEqual(result[0], {
    id: "valid", valid: true, reason: "permitted_steps_only",
    totalMinutes: 70, totalXp: 400, totalRewardValue: 30, totalCostValue: 2
  });
  assert.equal(result[1].valid, false);
  assert.equal(result[1].totalXp, null);
  assert.equal(result[2].valid, false);
});

test("rejects unsafe scoring weights and oversized scenario lists", () => {
  assert.throws(() => rankGameStrategies(sample(), { xpWeight: -1 }), /non-negative/);
  assert.throws(() => compareStrategyScenarios(sample(), Array(101).fill({ steps: [] })), /100 scenarios/);
});

test("does not trust stale, future-dated, or unrecognized evidence", () => {
  const old = new Date(Date.now() - 60 * 86400000).toISOString();
  const future = new Date(Date.now() + 86400000).toISOString();
  const result = normalizeGameKnowledge({
    evidence: [
      { id: "old", source: "official_docs", reference: "https://example.com/old", observedAt: old },
      { id: "future", source: "official_docs", reference: "https://example.com/future", observedAt: future }
    ],
    mechanics: [{ id: "a", name: "A", minutes: 1, xp: 1, evidenceId: "old", permitted: true }]
  });
  assert.equal(result.evidenceCount, 0);
  assert.equal(result.mechanics.length, 0);
});

test("public source code and datasets require explicit license evidence", () => {
  const now = new Date().toISOString();
  const knowledge = normalizeGameKnowledge({
    evidence: [
      { id: "source-no-license", source: "public_source_code", reference: "https://example.com/source", observedAt: now },
      { id: "source-open", source: "public_source_code", reference: "https://example.com/open", observedAt: now, licenseStatus: "open" },
      { id: "dataset-no-license", source: "licensed_dataset", reference: "https://example.com/data", observedAt: now }
    ],
    mechanics: []
  });
  assert.equal(knowledge.evidenceCount, 1);
  assert.equal(knowledge.rejectedEvidenceCount, 2);
});

test("only official documentation or API evidence can mark a strategy permitted", () => {
  const now = new Date().toISOString();
  const knowledge = normalizeGameKnowledge({
    evidence: [
      { id: "community", source: "community_research", reference: "https://example.com/community", observedAt: now },
      { id: "official", source: "official_api", reference: "https://example.com/api", observedAt: now }
    ],
    mechanics: [
      { id: "community-claim", name: "Community claim", minutes: 10, xp: 100, permitted: true, evidenceId: "community" },
      { id: "official-action", name: "Documented action", minutes: 10, xp: 90, permitted: true, evidenceId: "official" }
    ]
  });
  const result = rankGameStrategies(knowledge);
  assert.equal(result.plans.find(item => item.id === "community-claim").permitted, false);
  assert.equal(result.plans.find(item => item.id === "official-action").permitted, true);
});
