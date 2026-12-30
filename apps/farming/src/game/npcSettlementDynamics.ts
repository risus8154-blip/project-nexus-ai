export type NpcDemandCategory = "food" | "housing" | "healthcare" | "tools" | "clothing" | "education" | "leisure";
export interface NpcSettlementHouseholdDemand {
  householdId: string;
  memberCount: number;
  dailyIncomeNovara: number;
  dailyNeedNovara: number;
  unmetNeedNovara: number;
  preferredCategories: NpcDemandCategory[];
}
export interface NpcSettlementBusinessOffer {
  businessId: string;
  category: NpcDemandCategory;
  itemId: string;
  unitPriceNovara: number;
  availableQuantity: number;
  dailyCapacity: number;
  qualityScore: number;
  reputationScore: number;
  open: boolean;
}
export interface NpcCategoryDemandForecast {
  category: NpcDemandCategory;
  householdCount: number;
  estimatedUnits: number;
  unmetHouseholdNeedNovara: number;
}
export interface NpcBusinessDemandForecast {
  businessId: string;
  itemId: string;
  category: NpcDemandCategory;
  estimatedCustomerUnits: number;
  estimatedRevenueNovara: number;
  supplyShortfallUnits: number;
  competitionCount: number;
  demandPressure: "low" | "normal" | "high" | "critical";
  status: "forecast_only";
}
export interface NpcSettlementDynamicsResult {
  categoryForecasts: NpcCategoryDemandForecast[];
  businessForecasts: NpcBusinessDemandForecast[];
  householdPressure: Array<{ householdId: string; pressure: "stable" | "strained" | "critical"; unmetNeedNovara: number }>;
}
export type NpcSettlementDynamicsError = "invalid_household" | "invalid_business" | "invalid_input" | "duplicate_id";

/**
 * Deterministic, read-only settlement demand forecast. No sales, stock, prices,
 * wallets or relationships are changed. A server may use the forecast as input
 * to later authored decisions, never as an automatic mint/settlement command.
 */
export function forecastNpcSettlementDynamics(
  households: readonly NpcSettlementHouseholdDemand[],
  businesses: readonly NpcSettlementBusinessOffer[],
): { accepted: true; value: NpcSettlementDynamicsResult } | { accepted: false; reason: NpcSettlementDynamicsError } {
  const householdIds = households.map((h) => h.householdId);
  const businessIds = businesses.map((b) => b.businessId);
  if (new Set(householdIds).size !== householdIds.length || new Set(businessIds).size !== businessIds.length) {
    return { accepted: false, reason: "duplicate_id" };
  }
  if (households.some((h) => !h.householdId || !Number.isSafeInteger(h.memberCount) || h.memberCount < 1 ||
      !Number.isSafeInteger(h.dailyIncomeNovara) || h.dailyIncomeNovara < 0 ||
      !Number.isSafeInteger(h.dailyNeedNovara) || h.dailyNeedNovara < 0 ||
      !Number.isSafeInteger(h.unmetNeedNovara) || h.unmetNeedNovara < 0 ||
      h.unmetNeedNovara > h.dailyNeedNovara || !Array.isArray(h.preferredCategories))) {
    return { accepted: false, reason: "invalid_household" };
  }
  if (businesses.some((b) => !b.businessId || !b.itemId || !Number.isSafeInteger(b.unitPriceNovara) ||
      b.unitPriceNovara < 0 || !Number.isSafeInteger(b.availableQuantity) || b.availableQuantity < 0 ||
      !Number.isSafeInteger(b.dailyCapacity) || b.dailyCapacity < 0 ||
      !Number.isFinite(b.qualityScore) || b.qualityScore < 0 || b.qualityScore > 1 ||
      !Number.isFinite(b.reputationScore) || b.reputationScore < 0 || b.reputationScore > 1)) {
    return { accepted: false, reason: "invalid_business" };
  }

  const categories: NpcDemandCategory[] = ["food", "housing", "healthcare", "tools", "clothing", "education", "leisure"];
  const categoryForecasts = categories.map((category) => {
    const matching = households.filter((h) => h.preferredCategories.includes(category));
    const estimatedUnits = matching.reduce((sum, h) => sum + h.memberCount, 0);
    const unmetHouseholdNeedNovara = matching.reduce((sum, h) => sum + h.unmetNeedNovara, 0);
    return { category, householdCount: matching.length, estimatedUnits, unmetHouseholdNeedNovara };
  });
  const businessForecasts = businesses.map((business) => {
    const demand = categoryForecasts.find((item) => item.category === business.category)!;
    const competitors = businesses.filter((other) => other.category === business.category && other.businessId !== business.businessId && other.open);
    const qualityFactor = 0.75 + business.qualityScore * 0.25;
    const reputationFactor = 0.75 + business.reputationScore * 0.25;
    const share = business.open ? 1 / (competitors.length + 1) : 0;
    const estimatedCustomerUnits = Math.max(0, Math.floor(demand.estimatedUnits * share * qualityFactor * reputationFactor));
    const supplyShortfallUnits = Math.max(0, estimatedCustomerUnits - Math.min(business.availableQuantity, business.dailyCapacity));
    const pressure = supplyShortfallUnits >= Math.max(1, estimatedCustomerUnits * 0.5) ? "critical"
      : supplyShortfallUnits > 0 ? "high" : estimatedCustomerUnits > 0 ? "normal" : "low";
    return {
      businessId: business.businessId, itemId: business.itemId, category: business.category,
      estimatedCustomerUnits, estimatedRevenueNovara: estimatedCustomerUnits * business.unitPriceNovara,
      supplyShortfallUnits, competitionCount: competitors.length, demandPressure: pressure,
      status: "forecast_only" as const,
    };
  });
  const householdPressure = households.map((h) => ({
    householdId: h.householdId,
    unmetNeedNovara: h.unmetNeedNovara,
    pressure: h.unmetNeedNovara === 0 ? "stable" as const
      : h.unmetNeedNovara <= Math.max(1, h.dailyNeedNovara * 0.25) ? "strained" as const : "critical" as const,
  }));
  return { accepted: true, value: { categoryForecasts, businessForecasts, householdPressure } };
}

export interface NpcFamilyCareMember {
  npcId: string;
  lifeStage: "infant" | "child" | "teen" | "adult" | "elder";
  careNeed: number;
  availableCareMinutes: number;
  isGuardian: boolean;
}
export interface NpcFamilyCareAssessment {
  dependantNpcIds: string[];
  caregiverNpcIds: string[];
  uncoveredCareNeed: number;
  status: "covered" | "strained" | "critical";
}
/** Produces care-gap signals only; it does not assign guardianship or alter family bonds. */
export function assessNpcFamilyCare(members: readonly NpcFamilyCareMember[]): NpcFamilyCareAssessment | { error: "invalid_care_data" } {
  if (members.some((m) => !m.npcId || !Number.isFinite(m.careNeed) || m.careNeed < 0 || m.careNeed > 1 ||
      !Number.isFinite(m.availableCareMinutes) || m.availableCareMinutes < 0)) return { error: "invalid_care_data" };
  const dependants = members.filter((m) => m.lifeStage === "infant" || m.lifeStage === "child" || m.lifeStage === "elder");
  const caregivers = members.filter((m) => m.isGuardian && m.lifeStage !== "infant" && m.lifeStage !== "child");
  const need = dependants.reduce((sum, m) => sum + m.careNeed * 60, 0);
  const supply = caregivers.reduce((sum, m) => sum + m.availableCareMinutes, 0);
  const uncovered = Math.max(0, Math.ceil(need - supply));
  return { dependantNpcIds: dependants.map((m) => m.npcId), caregiverNpcIds: caregivers.map((m) => m.npcId),
    uncoveredCareNeed: uncovered, status: uncovered === 0 ? "covered" : uncovered <= 30 ? "strained" : "critical" };
}
