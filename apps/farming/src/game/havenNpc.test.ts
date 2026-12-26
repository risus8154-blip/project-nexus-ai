import { describe, expect, it } from "vitest";
import { HAVEN_NPCS, getNpcTopic, isNpcInInteractionRange } from "./havenNpc";
import { getNpcSchedule, stepNpcTowards } from "./havenNpcSchedule";

describe("Haven Island NPC interaction rules", () => {
  it("defines Mira and Tovan with stable identities, authored topics and story arcs", () => {
    expect(HAVEN_NPCS.map(npc => npc.id)).toEqual(["mira", "tovan"]);
    expect(HAVEN_NPCS.every(npc => npc.topics.length > 0 && npc.storyArc.title.length > 0)).toBe(true);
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
    const tovan = HAVEN_NPCS.find(npc => npc.id === "tovan")!;
    expect(getNpcTopic(tovan, 1)).toContain("no items or rewards");
    expect(getNpcTopic(tovan, 99)).toContain("not sure");
  });

  it("gives Mira and Tovan deterministic, distinct daily schedules", () => {
    expect(getNpcSchedule("mira", 60).activity).toBe("helping_residents");
    expect(getNpcSchedule("tovan", 60).activity).toBe("checking_bell");
    expect(getNpcSchedule("tovan", Number.NaN).activity).toBe("tending_forge");
  });

  it("moves NPCs toward a waypoint without overshooting", () => {
    expect(stepNpcTowards({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, 2)).toEqual({ x: 0.1, z: 0, moving: true });
    expect(stepNpcTowards({ x: 1, z: 0 }, { x: 1, z: 0 }, 1)).toEqual({ x: 1, z: 0, moving: false });
  });
});
