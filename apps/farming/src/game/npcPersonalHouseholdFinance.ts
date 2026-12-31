export type NpcPersonalLedgerKind = "wage_income" | "business_income" | "food" | "housing" | "healthcare" | "transport" | "education" | "family_support" | "savings_transfer";
export interface NpcPersonalLedgerEntry {
  id: string;
  npcId: string;
  householdId?: string;
  kind: NpcPersonalLedgerKind;
  amountNovara: number;
  worldTick: number;
  referenceId: string;
  status: "posted" | "voided";
}
export interface NpcPersonalFinanceSnapshot {
  npcId: string;
  availableNovara: number;
  reservedNovara: number;
  version: number;
}
export interface NpcPersonalExpenseProposal {
  id: string;
  npcId: string;
  householdId?: string;
  kind: Exclude<NpcPersonalLedgerKind, "wage_income" | "business_income">;
  amountNovara: number;
  referenceId: string;
  createdAtWorldTick: number;
  expiresAtWorldTick: number;
  expectedFinanceVersion: number;
  status: "proposed";
}
export type NpcPersonalFinanceResult<T> =
  | { accepted: true; value: T }
  | { accepted: false; reason: "invalid_identity" | "invalid_amount" | "invalid_time" | "stale_version" | "insufficient_funds" | "duplicate_reference" | "invalid_balance" | "expired" | "wrong_owner" };

/** Validates income/expense evidence without changing an NPC wallet. */
export function validateNpcPersonalLedgerEntry(
  entry: NpcPersonalLedgerEntry,
  ownerNpcId: string,
  worldTick: number,
): NpcPersonalFinanceResult<NpcPersonalLedgerEntry> {
  if (!entry.id || !entry.npcId || !entry.referenceId) return { accepted: false, reason: "invalid_identity" };
  if (entry.npcId !== ownerNpcId) return { accepted: false, reason: "wrong_owner" };
  if (!Number.isSafeInteger(entry.amountNovara) || entry.amountNovara < 0) return { accepted: false, reason: "invalid_amount" };
  if (!Number.isSafeInteger(entry.worldTick) || !Number.isSafeInteger(worldTick) || entry.worldTick < 0 || entry.worldTick > worldTick) {
    return { accepted: false, reason: "invalid_time" };
  }
  return { accepted: true, value: { ...entry } };
}

/** Creates a household/personal expense proposal only; settlement is a separate atomic server action. */
export function proposeNpcPersonalExpense(input: {
  proposalId: string;
  npcId: string;
  householdId?: string;
  kind: NpcPersonalExpenseProposal["kind"];
  amountNovara: number;
  referenceId: string;
  createdAtWorldTick: number;
  ttlWorldTicks: number;
  finance: NpcPersonalFinanceSnapshot;
  existingEntries: readonly NpcPersonalLedgerEntry[];
}): NpcPersonalFinanceResult<NpcPersonalExpenseProposal> {
  if (!input.proposalId.trim() || !input.npcId || !input.referenceId) return { accepted: false, reason: "invalid_identity" };
  if (input.finance.npcId !== input.npcId) return { accepted: false, reason: "wrong_owner" };
  if (!Number.isSafeInteger(input.amountNovara) || input.amountNovara < 1 ||
      !Number.isSafeInteger(input.finance.availableNovara) || !Number.isSafeInteger(input.finance.reservedNovara) ||
      input.finance.availableNovara < 0 || input.finance.reservedNovara < 0 ||
      input.finance.reservedNovara > input.finance.availableNovara) return { accepted: false, reason: "invalid_balance" };
  if (!Number.isSafeInteger(input.createdAtWorldTick) || input.createdAtWorldTick < 0 ||
      !Number.isSafeInteger(input.ttlWorldTicks) || input.ttlWorldTicks < 1) return { accepted: false, reason: "invalid_time" };
  if (input.existingEntries.some((entry) => entry.referenceId === input.referenceId && entry.status === "posted")) {
    return { accepted: false, reason: "duplicate_reference" };
  }
  if (input.amountNovara > input.finance.availableNovara - input.finance.reservedNovara) {
    return { accepted: false, reason: "insufficient_funds" };
  }
  return { accepted: true, value: {
    id: input.proposalId, npcId: input.npcId, householdId: input.householdId,
    kind: input.kind, amountNovara: input.amountNovara, referenceId: input.referenceId,
    createdAtWorldTick: input.createdAtWorldTick,
    expiresAtWorldTick: input.createdAtWorldTick + input.ttlWorldTicks,
    expectedFinanceVersion: input.finance.version, status: "proposed",
  } };
}

/** Re-checks owner, expiry and snapshot before a future server settlement may proceed. */
export function validateNpcExpenseSettlement(
  proposal: NpcPersonalExpenseProposal,
  finance: NpcPersonalFinanceSnapshot,
  ownerNpcId: string,
  worldTick: number,
): NpcPersonalFinanceResult<NpcPersonalExpenseProposal> {
  if (proposal.npcId !== ownerNpcId || finance.npcId !== ownerNpcId) return { accepted: false, reason: "wrong_owner" };
  if (finance.version !== proposal.expectedFinanceVersion) return { accepted: false, reason: "stale_version" };
  if (!Number.isSafeInteger(worldTick) || worldTick < proposal.createdAtWorldTick) return { accepted: false, reason: "invalid_time" };
  if (worldTick > proposal.expiresAtWorldTick) return { accepted: false, reason: "expired" };
  if (!Number.isSafeInteger(proposal.amountNovara) || proposal.amountNovara < 1 ||
      proposal.amountNovara > finance.availableNovara - finance.reservedNovara) return { accepted: false, reason: "insufficient_funds" };
  return { accepted: true, value: { ...proposal } };
}

export interface NpcHouseholdBudget {
  householdId: string;
  memberNpcIds: string[];
  dailyFoodNeedNovara: number;
  dailyHousingNeedNovara: number;
  dailyCareNeedNovara: number;
  dailyEducationNeedNovara: number;
}
export interface NpcHouseholdBudgetAssessment {
  householdId: string;
  totalDailyNeedNovara: number;
  availableDailyIncomeNovara: number;
  projectedDailySurplusNovara: number;
  shortfallNovara: number;
  pressure: "stable" | "strained" | "critical";
}
export function assessNpcHouseholdBudget(
  budget: NpcHouseholdBudget,
  availableDailyIncomeNovara: number,
): NpcPersonalFinanceResult<NpcHouseholdBudgetAssessment> {
  const needs = [budget.dailyFoodNeedNovara, budget.dailyHousingNeedNovara, budget.dailyCareNeedNovara, budget.dailyEducationNeedNovara];
  if (!budget.householdId || budget.memberNpcIds.length === 0) return { accepted: false, reason: "invalid_identity" };
  if (![...needs, availableDailyIncomeNovara].every((v) => Number.isSafeInteger(v) && v >= 0)) {
    return { accepted: false, reason: "invalid_amount" };
  }
  const total = needs.reduce((sum, value) => sum + value, 0);
  const shortfall = Math.max(0, total - availableDailyIncomeNovara);
  return { accepted: true, value: {
    householdId: budget.householdId, totalDailyNeedNovara: total,
    availableDailyIncomeNovara, projectedDailySurplusNovara: availableDailyIncomeNovara - total,
    shortfallNovara: shortfall,
    pressure: shortfall === 0 ? "stable" : shortfall <= total * 0.25 ? "strained" : "critical",
  } };
}
