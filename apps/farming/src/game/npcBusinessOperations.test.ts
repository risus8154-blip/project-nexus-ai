import { describe, expect, it } from "vitest";
import { activateNpcEmployment, completeNpcShift, createNpcPayrollQuote, validateNpcSupplierOrder } from "./npcBusinessOperations";
import type { NpcId } from "./npcPopulationContracts";

const worker = "npc_eli" as NpcId;
const contract = { id: "employment_1", businessId: "shop_1", workerNpcId: worker, roleId: "shopkeeper", wageNovaraPerShift: 15, shiftDurationWorldTicks: 10, shiftsPerPayPeriod: 5, startsAtWorldTick: 1, status: "offered" as const, version: 1 };
const activeContract = { ...contract, status: "active" as const, version: 2 };

describe("NOVARA NPC employment and business operations", () => {
  it("activates a version-checked employment contract", () => {
    const result = activateNpcEmployment(contract, "shop_1", worker, 1, 2);
    expect(result.accepted).toBe(true);
    if (result.accepted) expect(result.value.status).toBe("active");
  });
  it("records completed shifts without paying wages", () => {
    const shift = { id: "shift_1", contractId: contract.id, workerNpcId: worker, startedAtWorldTick: 2, scheduledEndWorldTick: 12, status: "started" as const, version: 1 };
    const result = completeNpcShift(shift, activeContract, 12, 1);
    expect(result.accepted).toBe(true);
    if (result.accepted) expect(result.value.status).toBe("completed");
    const quote = createNpcPayrollQuote(activeContract, result.accepted ? [result.value] : [], "pay_1", 13);
    expect(quote.accepted).toBe(true);
    if (quote.accepted) expect(quote.value.grossNovara).toBe(15);
  });
  it("does not quote wages for uncompleted shifts", () => {
    const shift = { id: "shift_2", contractId: contract.id, workerNpcId: worker, startedAtWorldTick: 2, scheduledEndWorldTick: 12, status: "started" as const, version: 1 };
    const result = createNpcPayrollQuote(activeContract, [shift], "pay_2", 13);
    expect(result.accepted).toBe(false);
  });
  it("validates supplier orders and rejects tampered totals", () => {
    const order = { id: "supply_1", buyerBusinessId: "shop_1", supplierNpcId: worker, itemId: "herbs", quantity: 4, unitPriceNovara: 3, totalNovara: 12, createdAtWorldTick: 5, expiresAtWorldTick: 20, status: "proposed" as const, version: 1 };
    const accepted = validateNpcSupplierOrder(order, 1, 10);
    expect(accepted.accepted).toBe(true);
    expect(validateNpcSupplierOrder({ ...order, totalNovara: 1 }, 1, 10).accepted).toBe(false);
  });
});
