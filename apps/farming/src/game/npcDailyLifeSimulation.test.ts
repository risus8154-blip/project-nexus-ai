import { describe, expect, it } from "vitest";
import type { NpcRuntimeState, NpcSchedule } from "./npcPopulationContracts";
import {
  advanceNpcDailyLife,
  calculateNpcCatchUpWindows,
} from "./npcDailyLifeSimulation";

const runtime: NpcRuntimeState = {
  npcId: "npc_mira" as NpcRuntimeState["npcId"],
  tier: "regional",
  location: {
    settlementId: "havenstead" as NpcRuntimeState["location"]["settlementId"],
    cellId: "village",
    locationId: "home",
    position: { x: 0, y: 0, z: 0 },
    activityId: "home",
  },
  needs: {
    energy: 0.4, hunger: 0.8, social: 0.5, safety: 0.9, health: 1,
    lastUpdatedWorldTick: 0,
  },
  inventory: { inventoryId: "npc-mira-inventory", capacitySlots: 20, itemCount: 2, version: 1 },
  lastSimulatedWorldTick: 0,
  checkpointVersion: 1,
};

const schedule: NpcSchedule = {
  npcId: runtime.npcId,
  timezoneRegionId: "haven_isles",
  version: 1,
  exceptionIds: [],
  blocks: [
    { id: "sleep", activityId: "rest", locationId: "home", startMinute: 0, endMinute: 360, priority: 5, interruptible: false, requiredRoleTags: [] },
    { id: "work", activityId: "work", locationId: "herbalist_shop", startMinute: 360, endMinute: 900, priority: 4, interruptible: true, requiredRoleTags: ["herbalist"] },
    { id: "social", activityId: "community", locationId: "village_square", startMinute: 900, endMinute: 1200, priority: 3, interruptible: true, requiredRoleTags: [] },
  ],
};

describe("NOVARA NPC daily-life simulation", () => {
  it("advances needs and schedule using the supplied trusted world clock", () => {
    const result = advanceNpcDailyLife(runtime, schedule, [], {
      fromWorldTick: 0,
      toWorldTick: 600,
      ticksPerMinute: 1,
      minuteOfDayAtToTick: 720,
    });
    expect(result.runtime.location.activityId).toBe("work");
    expect(result.runtime.needs.hunger).toBeLessThan(runtime.needs.hunger);
    expect(result.runtime.needs.energy).toBeLessThan(runtime.needs.energy);
    expect(result.runtime.lastSimulatedWorldTick).toBe(600);
    expect(result.runtime.checkpointVersion).toBe(2);
  });

  it("restores energy and social contact improves social need", () => {
    const resting = advanceNpcDailyLife(runtime, schedule, [], {
      fromWorldTick: 0, toWorldTick: 100, ticksPerMinute: 1, minuteOfDayAtToTick: 120,
    });
    expect(resting.runtime.needs.energy).toBeGreaterThan(runtime.needs.energy);

    const social = advanceNpcDailyLife(runtime, schedule, [], {
      fromWorldTick: 0, toWorldTick: 100, ticksPerMinute: 1, minuteOfDayAtToTick: 1000,
    });
    expect(social.runtime.needs.social).toBeGreaterThan(runtime.needs.social);
  });

  it("emits warnings when basic needs become critical", () => {
    const lowNeeds = {
      ...runtime,
      needs: { ...runtime.needs, energy: 0.1, hunger: 0.1, social: 0.1, safety: 0.1 },
    };
    const result = advanceNpcDailyLife(lowNeeds, schedule, [], {
      fromWorldTick: 0, toWorldTick: 100, ticksPerMinute: 1, minuteOfDayAtToTick: 720,
      isInDanger: true,
    });
    expect(result.warnings).toContain("needs_food");
    expect(result.warnings).toContain("needs_rest");
    expect(result.warnings).toContain("needs_social_contact");
    expect(result.warnings).toContain("feels_unsafe");
  });

  it("rejects backwards simulation and mismatched NPC schedules", () => {
    expect(() => advanceNpcDailyLife(runtime, schedule, [], {
      fromWorldTick: 10, toWorldTick: 5, ticksPerMinute: 1, minuteOfDayAtToTick: 60,
    })).toThrow();
    expect(() => advanceNpcDailyLife(runtime, { ...schedule, npcId: "npc_other" as NpcSchedule["npcId"] }, [], {
      fromWorldTick: 0, toWorldTick: 10, ticksPerMinute: 1, minuteOfDayAtToTick: 60,
    })).toThrow();
  });

  it("splits distant NPC catch-up into bounded deterministic windows", () => {
    expect(calculateNpcCatchUpWindows(0, 25, 10)).toEqual([
      { fromWorldTick: 0, toWorldTick: 10 },
      { fromWorldTick: 10, toWorldTick: 20 },
      { fromWorldTick: 20, toWorldTick: 25 },
    ]);
    expect(() => calculateNpcCatchUpWindows(10, 0, 5)).toThrow();
  });
});
