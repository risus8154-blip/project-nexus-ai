import { describe, expect, it } from "vitest";
import { counterNpcTradeOffer, validateNpcTradeAcceptance } from "./npcTradeNegotiation";
import type { NpcId } from "./npcPopulationContracts";

const a = "npc_a" as NpcId, b = "npc_b" as NpcId;
const offer = { id: "offer_1", fromNpcId: a, toNpcId: b, itemId: "iron_ore", quantity: 4, totalNovara: 40, createdAtWorldTick: 10, expiresAtWorldTick: 30, status: "proposed" as const, version: 1 };

describe("NOVARA NPC-to-NPC trade negotiation", () => {
  it("creates versioned counter-offers without settlement", () => {
    const result = counterNpcTradeOffer(offer, b, 1, { quantity: 3, totalNovara: 33 }, 12, "offer_2");
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.offer.status).toBe("countered");
      expect(result.offer.fromNpcId).toBe(b);
      expect(result.offer.toNpcId).toBe(a);
      expect(result.offer.version).toBe(2);
    }
  });
  it("rejects stale, expired and wrong-recipient proposals", () => {
    expect(counterNpcTradeOffer(offer, b, 0, { quantity: 1, totalNovara: 1 }, 12, "x").accepted).toBe(false);
    expect(counterNpcTradeOffer(offer, b, 1, { quantity: 1, totalNovara: 1 }, 31, "x").accepted).toBe(false);
    expect(validateNpcTradeAcceptance(offer, a, 1, 12).accepted).toBe(false);
  });
  it("marks acceptance only and never transfers assets", () => {
    const result = validateNpcTradeAcceptance(offer, b, 1, 12);
    expect(result.accepted).toBe(true);
    if (result.accepted) expect(result.offer.status).toBe("accepted");
    expect(offer.status).toBe("proposed");
  });
});
