export type FishRarity = "common" | "uncommon" | "rare" | "legendary";
export type FishHabitat = "pond" | "river" | "woodland-water";

export type FishSpecies = {
  id: string;
  name: string;
  iconKey: string;
  rarity: FishRarity;
  habitat: FishHabitat;
  preferredBait: string;
  note: string;
};

/**
 * Original NOVARA field-guide content. This is discovery/UI data only:
 * it does not define catch odds, inventory rewards, or server eligibility.
 */
export const NOVARA_FISH_CATALOGUE: readonly FishSpecies[] = [
  { id: "silver-minnow", name: "Silver Minnow", iconKey: "silver-minnow", rarity: "common", habitat: "pond", preferredBait: "Grain bait", note: "A lively little fish often seen near the Meadowbrook reeds." },
  { id: "sunscale-perch", name: "Sunscale Perch", iconKey: "sunscale-perch", rarity: "uncommon", habitat: "pond", preferredBait: "Worm bait", note: "Its golden scales catch the afternoon light." },
  { id: "reed-carp", name: "Reed Carp", iconKey: "reed-carp", rarity: "uncommon", habitat: "river", preferredBait: "Grain bait", note: "A patient bottom-feeder that favours quiet bends." },
  { id: "blueglass-trout", name: "Blueglass Trout", iconKey: "silver-minnow", rarity: "rare", habitat: "river", preferredBait: "Insect bait", note: "A swift fish with a cool blue shimmer." },
  { id: "moonfin-koi", name: "Moonfin Koi", iconKey: "moonfin-koi", rarity: "legendary", habitat: "woodland-water", preferredBait: "Glow bait", note: "A fabled visitor to secluded woodland pools." }
] as const;

export const FISH_HABITAT_LABELS: Record<FishHabitat, string> = {
  pond: "Meadowbrook Pond",
  river: "Riverside",
  "woodland-water": "Woodland Pools"
};

export function getFishByHabitat(habitat: FishHabitat): FishSpecies[] {
  return NOVARA_FISH_CATALOGUE.filter(fish => fish.habitat === habitat);
}

export function isFishRarity(value: string): value is FishRarity {
  return value === "common" || value === "uncommon" || value === "rare" || value === "legendary";
}
