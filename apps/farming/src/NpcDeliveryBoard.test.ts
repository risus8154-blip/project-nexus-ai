import { describe, expect, it } from "vitest";
import { DELIVERY_NPCS, getDeliveryNpc } from "./NpcDeliveryBoard";
describe("village delivery NPC roster",()=>{
 it("provides distinct neighbours for the six daily order slots",()=>{
  expect(DELIVERY_NPCS).toHaveLength(6);
  expect(new Set(DELIVERY_NPCS.map(n=>n.name)).size).toBe(6);
 });
 it("maps order slots deterministically and safely",()=>{
  expect(getDeliveryNpc(1).name).toBe("Mira the Baker");
  expect(getDeliveryNpc(6).name).toBe("Nora the Innkeeper");
  expect(getDeliveryNpc(7).name).toBe("Mira the Baker");
  expect(getDeliveryNpc(0).name).toBe("Mira the Baker");
 });
});
