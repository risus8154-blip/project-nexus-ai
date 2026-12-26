import { describe, expect, it } from "vitest";
import { HAVEN_NPCS, getNpcTopic, isNpcInInteractionRange } from "./havenNpc";

describe("Haven Island NPC interaction rules", () => {
  it("defines Mira with stable identity and authored topics", () => {
    expect(HAVEN_NPCS[0].id).toBe("mira");
    expect(HAVEN_NPCS[0].topics.length).toBeGreaterThan(0);
  });

  it("allows interaction inside range and rejects distant players", () => {
    expect(isNpcInInteractionRange({ x: 0, z: 0 }, { x: 3, z: 0 })).toBe(true);
    expect(isNpcInInteractionRange({ x: 0, z: 0 }, { x: 3.21, z: 0 })).toBe(false);
  });

  it("rejects invalid coordinates and invalid range", () => {
    expect(isNpcInInteractionRange({ x: Number.NaN, z: 0 }, { x: 0, z: 0 })).toBe(false);
    expect(isNpcInInteractionRange({ x: 0, z: 0 }, { x: 0, z: 0 }, -1)).toBe(false);
  });

  it("returns only authored dialogue and has a safe unknown-topic fallback", () => {
    expect(getNpcTopic(HAVEN_NPCS[0], 0)).toContain("journal");
    expect(getNpcTopic(HAVEN_NPCS[0], 99)).toContain("not sure");
  });
});
