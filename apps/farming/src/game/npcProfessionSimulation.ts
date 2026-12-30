import type { NpcId, NpcProfile } from "./npcPopulationContracts";

export type NpcWorkOrderStatus = "offered" | "accepted" | "in_progress" | "submitted" | "approved" | "rejected" | "cancelled";

export interface NpcProfessionDefinition {
  id: string;
  skillId: string;
  requiredSkillLevel: number;
  workActivityId: string;
  baseDurationWorldTicks: number;
  maxConcurrentOrders: number;
  allowedSettlementIds: string[];
}

export interface NpcWorkOrder {
  id: string;
  npcId: NpcId;
  professionId: string;
  taskId: string;
  status: NpcWorkOrderStatus;
  createdAtWorldTick: number;
  acceptedAtWorldTick?: number;
  dueAtWorldTick: number;
  submittedAtWorldTick?: number;
  requiredSkillLevel: number;
  requiredItemIds: string[];
  rewardQuoteId?: string;
  version: number;
}

export interface NpcProfessionCheckpoint {
  npcId: NpcId;
  professionId: string;
  skillId: string;
  completedOrders: number;
  failedOrders: number;
  activeOrderIds: string[];
  lastWorkedAtWorldTick: number;
  version: number;
}

export type NpcProfessionDecision =
  | { accepted: true; order: NpcWorkOrder; checkpoint: NpcProfessionCheckpoint }
  | { accepted: false; reason: "wrong_npc" | "wrong_profession" | "skill_too_low" | "too_many_orders" | "invalid_time" | "invalid_order_state" | "already_active" };

/** Validates work-order acceptance only. Reward settlement is a separate server transaction. */
export function acceptNpcWorkOrder(
  profile: NpcProfile,
  definition: NpcProfessionDefinition,
  checkpoint: NpcProfessionCheckpoint,
  order: NpcWorkOrder,
  worldTick: number,
): NpcProfessionDecision {
  if (order.npcId !== profile.npcId || checkpoint.npcId !== profile.npcId) return { accepted: false, reason: "wrong_npc" };
  if (order.professionId !== definition.id || checkpoint.professionId !== definition.id || checkpoint.skillId !== definition.skillId) {
    return { accepted: false, reason: "wrong_profession" };
  }
  if (!Number.isSafeInteger(worldTick) || worldTick < order.createdAtWorldTick || worldTick < checkpoint.lastWorkedAtWorldTick) {
    return { accepted: false, reason: "invalid_time" };
  }
  const skill = profile.skillLevels[definition.skillId] ?? 0;
  if (skill < Math.max(definition.requiredSkillLevel, order.requiredSkillLevel)) return { accepted: false, reason: "skill_too_low" };
  if (order.status !== "offered") return { accepted: false, reason: "invalid_order_state" };
  if (checkpoint.activeOrderIds.includes(order.id)) return { accepted: false, reason: "already_active" };
  if (checkpoint.activeOrderIds.length >= definition.maxConcurrentOrders) return { accepted: false, reason: "too_many_orders" };

  const acceptedOrder: NpcWorkOrder = {
    ...order,
    status: "accepted",
    acceptedAtWorldTick: worldTick,
    version: order.version + 1,
  };
  return {
    accepted: true,
    order: acceptedOrder,
    checkpoint: {
      ...checkpoint,
      activeOrderIds: [...checkpoint.activeOrderIds, order.id],
      version: checkpoint.version + 1,
    },
  };
}

/** Advances accepted work deterministically; does not approve or pay rewards. */
export function advanceNpcWorkOrder(
  order: NpcWorkOrder,
  definition: NpcProfessionDefinition,
  fromWorldTick: number,
  toWorldTick: number,
): NpcWorkOrder {
  if (!Number.isSafeInteger(fromWorldTick) || !Number.isSafeInteger(toWorldTick) ||
      toWorldTick < fromWorldTick || fromWorldTick < (order.acceptedAtWorldTick ?? order.createdAtWorldTick)) {
    throw new Error("Invalid NPC work-order time window");
  }
  if (order.status !== "accepted" && order.status !== "in_progress") return order;
  const worked = toWorldTick - (order.acceptedAtWorldTick ?? fromWorldTick);
  return {
    ...order,
    status: worked >= definition.baseDurationWorldTicks ? "submitted" : "in_progress",
    submittedAtWorldTick: worked >= definition.baseDurationWorldTicks ? toWorldTick : undefined,
    version: order.version + 1,
  };
}
