import type { NpcId, NpcSettlementId } from "./npcPopulationContracts";

export interface NpcShopStockLine {
  itemId: string;
  quantity: number;
  unitPriceNovara: number;
  buyCapacity: number;
  buyPriceNovara: number;
}
export interface NpcOwnedBusiness {
  id: string;
  ownerNpcId: NpcId;
  settlementId: NpcSettlementId;
  nameKey: string;
  businessType: "general_store" | "blacksmith" | "herbalist" | "farm_stall" | "workshop" | "tavern";
  open: boolean;
  stock: NpcShopStockLine[];
  version: number;
}
export interface NpcTradeQuote {
  id: string;
  businessId: string;
  playerId: string;
  itemId: string;
  quantity: number;
  side: "player_buys" | "player_sells";
  totalNovara: number;
  createdAtWorldTick: number;
  expiresAtWorldTick: number;
  businessVersion: number;
  status: "quoted";
}
export type NpcTradeQuoteResult =
  | { accepted: true; quote: NpcTradeQuote }
  | { accepted: false; reason: "closed" | "unknown_item" | "invalid_quantity" | "insufficient_stock" | "insufficient_buy_capacity" | "invalid_price" | "invalid_time" | "invalid_quote" };

/** Produces a read-only quote. It does not reserve stock, debit NOVARA, or transfer items. */
export function createNpcTradeQuote(
  business: NpcOwnedBusiness,
  playerId: string,
  quoteId: string,
  itemId: string,
  quantity: number,
  side: "player_buys" | "player_sells",
  worldTick: number,
  ttlWorldTicks = 5,
): NpcTradeQuoteResult {
  if (!Number.isSafeInteger(worldTick) || !Number.isSafeInteger(ttlWorldTicks) || ttlWorldTicks < 1) {
    return { accepted: false, reason: "invalid_time" };
  }
  if (!business.open) return { accepted: false, reason: "closed" };
  if (!playerId.trim() || !quoteId.trim() || !itemId.trim() || !Number.isSafeInteger(quantity) || quantity < 1) {
    return { accepted: false, reason: "invalid_quantity" };
  }
  const line = business.stock.find((entry) => entry.itemId === itemId);
  if (!line) return { accepted: false, reason: "unknown_item" };
  const unitPrice = side === "player_buys" ? line.unitPriceNovara : line.buyPriceNovara;
  if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) return { accepted: false, reason: "invalid_price" };
  if (side === "player_buys" && line.quantity < quantity) return { accepted: false, reason: "insufficient_stock" };
  if (side === "player_sells" && line.buyCapacity < quantity) return { accepted: false, reason: "insufficient_buy_capacity" };
  const totalNovara = unitPrice * quantity;
  if (!Number.isSafeInteger(totalNovara)) return { accepted: false, reason: "invalid_price" };
  return {
    accepted: true,
    quote: {
      id: quoteId, businessId: business.id, playerId, itemId, quantity, side, totalNovara,
      createdAtWorldTick: worldTick, expiresAtWorldTick: worldTick + ttlWorldTicks,
      businessVersion: business.version, status: "quoted",
    },
  };
}

export interface NpcProductionRecipe {
  id: string;
  inputs: Array<{ itemId: string; quantity: number }>;
  outputs: Array<{ itemId: string; quantity: number }>;
  durationWorldTicks: number;
  requiredSkillId: string;
  requiredSkillLevel: number;
}
export interface NpcProductionOrder {
  id: string;
  businessId: string;
  recipeId: string;
  status: "proposed" | "queued" | "running" | "completed" | "cancelled";
  startedAtWorldTick?: number;
  completesAtWorldTick?: number;
  version: number;
}

/** Validates a proposed recipe/order only; inputs are not consumed and outputs are not minted. */
export function validateNpcProductionOrder(
  recipe: NpcProductionRecipe,
  order: NpcProductionOrder,
  business: NpcOwnedBusiness,
  ownerSkillLevel: number,
  worldTick: number,
): { accepted: true; completesAtWorldTick: number } | { accepted: false; reason: "wrong_business" | "wrong_recipe" | "business_closed" | "invalid_state" | "skill_too_low" | "invalid_recipe" | "invalid_time" } {
  if (order.businessId !== business.id) return { accepted: false, reason: "wrong_business" };
  if (order.recipeId !== recipe.id) return { accepted: false, reason: "wrong_recipe" };
  if (!business.open) return { accepted: false, reason: "business_closed" };
  if (order.status !== "proposed") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(worldTick) || !Number.isSafeInteger(recipe.durationWorldTicks) || recipe.durationWorldTicks < 1) return { accepted: false, reason: "invalid_time" };
  if (!Number.isFinite(ownerSkillLevel) || ownerSkillLevel < recipe.requiredSkillLevel) return { accepted: false, reason: "skill_too_low" };
  const validLines = (lines: Array<{ itemId: string; quantity: number }>) => lines.length > 0 && lines.every((line) => !!line.itemId && Number.isSafeInteger(line.quantity) && line.quantity > 0);
  if (!validLines(recipe.inputs) || !validLines(recipe.outputs) || !recipe.requiredSkillId) return { accepted: false, reason: "invalid_recipe" };
  return { accepted: true, completesAtWorldTick: worldTick + recipe.durationWorldTicks };
}
