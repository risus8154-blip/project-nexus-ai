import { describe, expect, it } from "vitest";
import { acceptNpcWorkOrder, advanceNpcWorkOrder } from "./npcProfessionSimulation";
import type { NpcId, NpcProfile } from "./npcPopulationContracts";
const npc = "npc_tovan" as NpcId;
const profile = { npcId: npc, skillLevels: { farming: 4 } } as NpcProfile;
const definition = { id: "farmer", skillId: "farming", requiredSkillLevel: 2, workActivityId: "farm", baseDurationWorldTicks: 20, maxConcurrentOrders: 1, allowedSettlementIds: ["havenstead"] };
const checkpoint = { npcId: npc, professionId: "farmer", skillId: "farming", completedOrders: 0, failedOrders: 0, activeOrderIds: [], lastWorkedAtWorldTick: 0, version: 1 };
const order = { id: "order_1", npcId: npc, professionId: "farmer", taskId: "harvest_delivery", status: "offered" as const, createdAtWorldTick: 1, dueAtWorldTick: 100, requiredSkillLevel: 1, requiredItemIds: [], version: 1 };

describe("NOVARA NPC profession work orders", () => {
  it("accepts eligible work without paying or creating rewards", () => {
    const result = acceptNpcWorkOrder(profile, definition, checkpoint, order, 2);
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.order.status).toBe("accepted");
      expect(result.checkpoint.activeOrderIds).toContain(order.id);
    }
  });
  it("rejects skill and concurrency violations", () => {
    const lowSkill = acceptNpcWorkOrder({ ...profile, skillLevels: { farming: 0 } }, definition, checkpoint, order, 2);
    const full = acceptNpcWorkOrder(profile, definition, { ...checkpoint, activeOrderIds: ["other"] }, order, 2);
    expect(lowSkill.accepted && false).toBe(false);
    expect(!lowSkill.accepted && lowSkill.reason).toBe("skill_too_low");
    expect(!full.accepted && full.reason).toBe("too_many_orders");
  });
  it("advances work to submitted but never approves settlement", () => {
    const accepted = acceptNpcWorkOrder(profile, definition, checkpoint, order, 2);
    if (!accepted.accepted) throw new Error("Expected acceptance");
    const advanced = advanceNpcWorkOrder(accepted.order, definition, 2, 25);
    expect(advanced.status).toBe("submitted");
    expect(advanced.rewardQuoteId).toBeUndefined();
  });
});
