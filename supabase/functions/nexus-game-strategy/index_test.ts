import { assertEquals } from "jsr:@std/assert@1";
import { normalizeGameKnowledge, rankGameStrategies } from "../../../scripts/nexus-game-intelligence.mjs";

Deno.test("strategy engine ranks only evidence-backed permitted activities", () => {
  const now = new Date().toISOString();
  const knowledge = normalizeGameKnowledge({
    gameId: "demo-game",
    evidence: [{ id: "official", source: "official_docs", reference: "https://example.com/rules", observedAt: now, licenseStatus: "official" }],
    mechanics: [
      { id: "quest", name: "Daily quest", minutes: 10, xp: 100, rewardValue: 20, costValue: 0, risk: 0.05, permitted: true, evidenceId: "official" },
      { id: "blocked", name: "Unverified exploit", minutes: 1, xp: 9999, rewardValue: 99, permitted: false, evidenceId: "official" },
    ],
    observations: [],
  });
  const report = rankGameStrategies(knowledge);
  assertEquals(report.recommendedPlanId, "quest");
  assertEquals(report.plans.find((item: { id: string }) => item.id === "blocked")?.recommendation, "blocked_not_verified_permitted");
});

Deno.test("empty evidence does not produce a strategy candidate", () => {
  const knowledge = normalizeGameKnowledge({ gameId: "empty", evidence: [], mechanics: [{ id: "x", name: "X", minutes: 1, xp: 1, permitted: true, evidenceId: "missing" }] });
  assertEquals(knowledge.mechanics.length, 0);
});
