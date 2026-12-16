import { describe, expect, it } from "vitest";
import { FISH_HABITAT_LABELS, getFishByHabitat, isFishRarity, NOVARA_FISH_CATALOGUE } from "./fishCatalog";

describe("NOVARA fishing field guide", () => {
  it("keeps stable unique species identifiers", () => {
    const ids = NOVARA_FISH_CATALOGUE.map(fish => fish.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(5);
  });

  it("groups species into the intended habitats", () => {
    expect(getFishByHabitat("pond").map(fish => fish.id)).toEqual(["silver-minnow", "sunscale-perch"]);
    expect(getFishByHabitat("river").map(fish => fish.id)).toEqual(["reed-carp", "blueglass-trout"]);
    expect(getFishByHabitat("woodland-water").map(fish => fish.id)).toEqual(["moonfin-koi"]);
    expect(FISH_HABITAT_LABELS["woodland-water"]).toBe("Woodland Pools");
  });

  it("recognizes only the supported rarity labels", () => {
    expect(["common", "uncommon", "rare", "legendary"].every(isFishRarity)).toBe(true);
    expect(isFishRarity("mythic")).toBe(false);
  });

  it("keeps catalogue entries descriptive and non-economic", () => {
    for (const fish of NOVARA_FISH_CATALOGUE) {
      expect(fish.name.length).toBeGreaterThan(2);
      expect(fish.note.length).toBeGreaterThan(10);
      expect(fish).not.toHaveProperty("reward");
      expect(fish).not.toHaveProperty("catchOdds");
      expect(fish).not.toHaveProperty("tokenReward");
    }
  });
});
