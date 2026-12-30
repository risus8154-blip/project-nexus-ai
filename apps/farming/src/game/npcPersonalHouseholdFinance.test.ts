import { describe, expect, it } from "vitest";
import { assessNpcHouseholdBudget, proposeNpcPersonalExpense, validateNpcExpenseSettlement, validateNpcPersonalLedgerEntry } from "./npcPersonalHouseholdFinance";

const finance = { npcId: "npc-a", availableNovara: 100, reservedNovara: 20, version: 7 };
const proposalInput = { proposalId: "expense-1", npcId: "npc-a", householdId: "home-a",
  kind: "food" as const, amountNovara: 30, referenceId: "meal-day-4",
  createdAtWorldTick: 100, ttlWorldTicks: 10, finance, existingEntries: [] };

describe("NPC personal and household finance", () => {
  it("validates owner-scoped personal ledger evidence", () => {
    expect(validateNpcPersonalLedgerEntry({ id: "e", npcId: "npc-a", kind: "wage_income", amountNovara: 20,
      worldTick: 3, referenceId: "pay-1", status: "posted" }, "npc-a", 4).accepted).toBe(true);
    expect(validateNpcPersonalLedgerEntry({ id: "e", npcId: "npc-b", kind: "wage_income", amountNovara: 20,
      worldTick: 3, referenceId: "pay-1", status: "posted" }, "npc-a", 4)).toEqual({ accepted: false, reason: "wrong_owner" });
  });
  it("proposes expenses within unreserved funds and rechecks versions", () => {
    const result = proposeNpcPersonalExpense(proposalInput);
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.value.expectedFinanceVersion).toBe(7);
      expect(validateNpcExpenseSettlement(result.value, finance, "npc-a", 105).accepted).toBe(true);
      expect(validateNpcExpenseSettlement(result.value, { ...finance, version: 8 }, "npc-a", 105))
        .toEqual({ accepted: false, reason: "stale_version" });
    }
  });
  it("rejects overspending and duplicate posted references", () => {
    expect(proposeNpcPersonalExpense({ ...proposalInput, amountNovara: 81 }))
      .toEqual({ accepted: false, reason: "insufficient_funds" });
    expect(proposeNpcPersonalExpense({ ...proposalInput, existingEntries: [{
      id: "old", npcId: "npc-a", kind: "food", amountNovara: 30, worldTick: 99,
      referenceId: "meal-day-4", status: "posted",
    }] })).toEqual({ accepted: false, reason: "duplicate_reference" });
  });
  it("assesses household budget pressure without transferring funds", () => {
    const result = assessNpcHouseholdBudget({ householdId: "home-a", memberNpcIds: ["npc-a", "npc-b"],
      dailyFoodNeedNovara: 20, dailyHousingNeedNovara: 10, dailyCareNeedNovara: 5, dailyEducationNeedNovara: 5 }, 25);
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.value.shortfallNovara).toBe(15);
      expect(result.value.pressure).toBe("strained");
    }
  });
});
