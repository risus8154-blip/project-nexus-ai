import { describe, expect, it } from "vitest";
import { createNpcTradeQuote, validateNpcProductionOrder } from "./npcBusinessEconomy";
import type { NpcId, NpcSettlementId } from "./npcPopulationContracts";

const business = {
  id: "shop_mira", ownerNpcId: "npc_mira" as NpcId, settlementId: "havenstead" as NpcSettlementId,
  nameKey: "shop.herbalist", businessType: "herbalist" as const, open: true, version: 4,
  stock: [{ itemId: "herb_bundle", quantity: 8, unitPriceNovara: 12, buyCapacity: 5, buyPriceNovara: 7 }],
};

describe("NOVARA NPC-owned business economy", () => {
  it("quotes both directions without changing stock", () => {
    const buy = createNpcTradeQuote(business, "player_1", "q1", "herb_bundle", 2, "player_buys", 10);
    const sell = createNpcTradeQuote(business, "player_1", "q2", "herb_bundle", 2, "player_sells", 10);
    expect(buy.accepted && buy.quote.totalNovara).toBe(24);
    expect(sell.accepted && sell.quote.totalNovara).toBe(14);
    expect(business.stock[0].quantity).toBe(8);
  });
  it("rejects stock, capacity and closed-shop violations", () => {
    expect(createNpcTradeQuote(business, "p", "q", "herb_bundle", 9, "player_buys", 1).accepted).toBe(false);
    expect(createNpcTradeQuote(business, "p", "q", "herb_bundle", 6, "player_sells", 1).accepted).toBe(false);
    expect(createNpcTradeQuote({ ...business, open: false }, "p", "q", "herb_bundle", 1, "player_buys", 1).accepted).toBe(false);
  });
  it("validates production without consuming inputs or creating outputs", () => {
    const recipe = { id: "tea", inputs: [{ itemId: "herb_bundle", quantity: 2 }], outputs: [{ itemId: "tea", quantity: 1 }], durationWorldTicks: 20, requiredSkillId: "herbalism", requiredSkillLevel: 2 };
    const order = { id: "prod_1", businessId: business.id, recipeId: "tea", status: "proposed" as const, version: 1 };
    const result = validateNpcProductionOrder(recipe, order, business, 3, 100);
    expect(result.accepted).toBe(true);
    expect(business.stock[0].quantity).toBe(8);
  });
});
