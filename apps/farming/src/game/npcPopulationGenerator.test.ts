import { describe, expect, it } from "vitest";
import {
  generateNpcPopulation,
  summarizeNpcPopulation,
  takeNpcPopulationBatch,
} from "./npcPopulationGenerator";

describe("NOVARA deterministic NPC population generator", () => {
  it("reserves authored major NPCs and streams the remaining population", () => {
    const records = [...generateNpcPopulation({
      worldSeed: "novara-test-world",
      targetPopulation: 12,
      majorAuthoredTarget: 2,
    })];
    expect(records).toHaveLength(10);
    expect(records.every((record) => record.identity.importance === "individual_population")).toBe(true);
  });

  it("reproduces the same identity, name, personality and schedule from the same seed", () => {
    const config = { worldSeed: "novara-stable-seed", targetPopulation: 5, majorAuthoredTarget: 1 };
    const first = [...generateNpcPopulation(config)];
    const second = [...generateNpcPopulation(config)];
    expect(second).toEqual(first);
  });

  it("creates distinct stable IDs for every generated record", () => {
    const records = [...generateNpcPopulation({
      worldSeed: "novara-unique-id-check",
      targetPopulation: 250,
      majorAuthoredTarget: 0,
    })];
    expect(new Set(records.map((record) => record.identity.id)).size).toBe(records.length);
  });

  it("gives every generated inhabitant persistent life details", () => {
    const [record] = [...generateNpcPopulation({
      worldSeed: "novara-life-details",
      targetPopulation: 3,
      majorAuthoredTarget: 0,
    })];
    expect(record.identity.canonicalName.length).toBeGreaterThan(2);
    expect(record.identity.householdId).toBeTruthy();
    expect(record.profile.personality.values.length).toBeGreaterThan(0);
    expect(record.profile.goals.length).toBeGreaterThan(0);
    expect(record.profile.occupationId).toBeTruthy();
    expect(record.profile.appearance.seed).toBe(record.identity.identitySeed);
    expect(record.schedule.blocks.length).toBeGreaterThanOrEqual(3);
  });

  it("summarizes the 90,000 target without allocating all NPC records", () => {
    const summary = summarizeNpcPopulation({ worldSeed: "novara-world-v1" });
    expect(summary.targetPopulation).toBe(90_000);
    expect(summary.majorAuthoredTarget).toBe(900);
    expect(summary.generatedPopulationTarget).toBe(89_100);
    expect(Object.values(summary.realmCounts).reduce((sum, count) => sum + count, 0)).toBe(89_100);
  });

  it("returns bounded batches for offline tools", () => {
    const config = { worldSeed: "novara-batch", targetPopulation: 20, majorAuthoredTarget: 0 };
    const batch = takeNpcPopulationBatch(config, 5, 4);
    expect(batch).toHaveLength(4);
    expect(batch[0]?.identity.id).toBe([...generateNpcPopulation(config)][5]?.identity.id);
  });

  it("rejects invalid population settings", () => {
    expect(() => [...generateNpcPopulation({ worldSeed: " ", targetPopulation: 10 })]).toThrow();
    expect(() => summarizeNpcPopulation({ worldSeed: "world", targetPopulation: 2, majorAuthoredTarget: 3 })).toThrow();
    expect(() => takeNpcPopulationBatch({ worldSeed: "world", targetPopulation: 2 }, -1, 1)).toThrow();
  });
});
