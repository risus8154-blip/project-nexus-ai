import { describe, expect, it } from "vitest";
import { assessNpcFamilyCare, forecastNpcSettlementDynamics } from "./npcSettlementDynamics";

describe("NPC settlement dynamics", () => {
  it("forecasts household demand and business competition without settling trades", () => {
    const result = forecastNpcSettlementDynamics([
      { householdId: "h1", memberCount: 4, dailyIncomeNovara: 80, dailyNeedNovara: 90,
        unmetNeedNovara: 10, preferredCategories: ["food", "healthcare"] },
      { householdId: "h2", memberCount: 2, dailyIncomeNovara: 100, dailyNeedNovara: 50,
        unmetNeedNovara: 0, preferredCategories: ["food"] },
    ], [
      { businessId: "b1", category: "food", itemId: "bread", unitPriceNovara: 4,
        availableQuantity: 2, dailyCapacity: 20, qualityScore: 1, reputationScore: 1, open: true },
      { businessId: "b2", category: "food", itemId: "stew", unitPriceNovara: 5,
        availableQuantity: 10, dailyCapacity: 20, qualityScore: 0.5, reputationScore: 0.5, open: true },
    ]);
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.value.categoryForecasts.find((c) => c.category === "food")?.estimatedUnits).toBe(6);
      expect(result.value.businessForecasts[0]?.competitionCount).toBe(1);
      expect(result.value.businessForecasts[0]?.status).toBe("forecast_only");
      expect(result.value.householdPressure[0]?.pressure).toBe("strained");
    }
  });
  it("rejects duplicate or malformed settlement inputs", () => {
    expect(forecastNpcSettlementDynamics([
      { householdId: "h", memberCount: 1, dailyIncomeNovara: 1, dailyNeedNovara: 1, unmetNeedNovara: 0, preferredCategories: [] },
      { householdId: "h", memberCount: 2, dailyIncomeNovara: 1, dailyNeedNovara: 1, unmetNeedNovara: 0, preferredCategories: [] },
    ], [])).toEqual({ accepted: false, reason: "duplicate_id" });
  });
  it("assesses family care gaps without rewriting guardianship", () => {
    expect(assessNpcFamilyCare([
      { npcId: "child-1", lifeStage: "child", careNeed: 1, availableCareMinutes: 0, isGuardian: false },
      { npcId: "parent-1", lifeStage: "adult", careNeed: 0.1, availableCareMinutes: 20, isGuardian: true },
    ])).toEqual({ dependantNpcIds: ["child-1"], caregiverNpcIds: ["parent-1"],
      uncoveredCareNeed: 40, status: "critical" });
  });
});
