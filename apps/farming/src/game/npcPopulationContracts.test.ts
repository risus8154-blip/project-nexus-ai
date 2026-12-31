import { describe, expect, it } from "vitest";
import {
  isValidNpcPersonality,
  stableNpcSeed,
  type NpcPersonality,
} from "./npcPopulationContracts";

const validPersonality: NpcPersonality = {
  sociability: 0.6,
  caution: 0.4,
  curiosity: 0.8,
  patience: 0.5,
  generosity: 0.7,
  ambition: 0.3,
  honesty: 0.9,
  riskTolerance: 0.2,
  loyalty: 0.8,
  adaptability: 0.6,
  values: ["community", "craft"],
  fears: ["deep_water"],
  preferences: ["quiet_mornings"],
  speechStyleId: "haven_coastal_plainspoken",
};

describe("NOVARA persistent NPC population contracts", () => {
  it("accepts a complete normalized personality profile", () => {
    expect(isValidNpcPersonality(validPersonality)).toBe(true);
  });

  it("rejects traits outside the normalized range", () => {
    expect(isValidNpcPersonality({ ...validPersonality, curiosity: 1.01 })).toBe(false);
    expect(isValidNpcPersonality({ ...validPersonality, caution: -0.01 })).toBe(false);
  });

  it("rejects non-finite traits", () => {
    expect(isValidNpcPersonality({ ...validPersonality, patience: Number.NaN })).toBe(false);
    expect(isValidNpcPersonality({ ...validPersonality, honesty: Number.POSITIVE_INFINITY })).toBe(false);
  });

  it("requires a speech style and trait collections", () => {
    expect(isValidNpcPersonality({ ...validPersonality, speechStyleId: "" })).toBe(false);
    expect(isValidNpcPersonality({ ...validPersonality, values: null as unknown as string[] })).toBe(false);
  });

  it("produces stable seeds for the same world and NPC key", () => {
    expect(stableNpcSeed("novara-world-v1", "haven:mira")).toBe(
      stableNpcSeed("novara-world-v1", "haven:mira"),
    );
  });

  it("separates different NPC keys and world seeds", () => {
    expect(stableNpcSeed("novara-world-v1", "haven:mira")).not.toBe(
      stableNpcSeed("novara-world-v1", "haven:tovan"),
    );
    expect(stableNpcSeed("novara-world-v1", "haven:mira")).not.toBe(
      stableNpcSeed("novara-world-v2", "haven:mira"),
    );
  });
});
