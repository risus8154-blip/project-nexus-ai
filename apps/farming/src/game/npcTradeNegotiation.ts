import type { NpcId } from "./npcPopulationContracts";

export interface NpcTradeOffer {
  id: string;
  fromNpcId: NpcId;
  toNpcId: NpcId;
  itemId: string;
  quantity: number;
  totalNovara: number;
  createdAtWorldTick: number;
  expiresAtWorldTick: number;
  status: "proposed" | "countered" | "accepted" | "rejected" | "expired";
  version: number;
}
export type NpcTradeDecision =
  | { accepted: true; offer: NpcTradeOffer }
  | { accepted: false; reason: "self_trade" | "invalid_quantity" | "invalid_price" | "invalid_time" | "expired" | "wrong_recipient" | "invalid_state" | "stale_version" };

/** NPC-to-NPC negotiation creates a proposal only; it never transfers inventory or NOVARA. */
export function counterNpcTradeOffer(
  offer: NpcTradeOffer,
  recipientNpcId: NpcId,
  expectedVersion: number,
  counter: { quantity: number; totalNovara: number },
  worldTick: number,
  newOfferId: string,
): NpcTradeDecision {
  if (offer.fromNpcId === offer.toNpcId) return { accepted: false, reason: "self_trade" };
  if (recipientNpcId !== offer.toNpcId) return { accepted: false, reason: "wrong_recipient" };
  if (offer.version !== expectedVersion) return { accepted: false, reason: "stale_version" };
  if (offer.status !== "proposed" && offer.status !== "countered") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(worldTick) || worldTick > offer.expiresAtWorldTick || worldTick < offer.createdAtWorldTick) return { accepted: false, reason: "expired" };
  if (!Number.isSafeInteger(counter.quantity) || counter.quantity < 1) return { accepted: false, reason: "invalid_quantity" };
  if (!Number.isSafeInteger(counter.totalNovara) || counter.totalNovara < 0) return { accepted: false, reason: "invalid_price" };
  if (!newOfferId.trim()) return { accepted: false, reason: "invalid_state" };
  return {
    accepted: true,
    offer: {
      ...offer, id: newOfferId, fromNpcId: offer.toNpcId, toNpcId: offer.fromNpcId,
      quantity: counter.quantity, totalNovara: counter.totalNovara,
      createdAtWorldTick: worldTick, status: "countered", version: offer.version + 1,
    },
  };
}

export function validateNpcTradeAcceptance(
  offer: NpcTradeOffer,
  acceptingNpcId: NpcId,
  expectedVersion: number,
  worldTick: number,
): NpcTradeDecision {
  if (offer.fromNpcId === offer.toNpcId) return { accepted: false, reason: "self_trade" };
  if (acceptingNpcId !== offer.toNpcId) return { accepted: false, reason: "wrong_recipient" };
  if (offer.version !== expectedVersion) return { accepted: false, reason: "stale_version" };
  if (offer.status !== "proposed" && offer.status !== "countered") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(worldTick) || worldTick < offer.createdAtWorldTick || worldTick > offer.expiresAtWorldTick) return { accepted: false, reason: "expired" };
  if (!Number.isSafeInteger(offer.quantity) || offer.quantity < 1) return { accepted: false, reason: "invalid_quantity" };
  if (!Number.isSafeInteger(offer.totalNovara) || offer.totalNovara < 0) return { accepted: false, reason: "invalid_price" };
  return { accepted: true, offer: { ...offer, status: "accepted", version: offer.version + 1 } };
}
