/**
 * Deterministic population manifest and record generator.
 *
 * This creates reproducible content records only. It does not persist data,
 * create Unreal actors, run NPC AI, or authorize economy actions.
 */
import {
  stableNpcSeed,
  type NpcIdentity,
  type NpcLifeGoal,
  type NpcPersonality,
  type NpcProfile,
  type NpcRealmId,
  type NpcSchedule,
  type NpcScheduleBlock,
  type NpcSettlementId,
} from "./npcPopulationContracts";

export interface NpcPopulationConfig {
  worldSeed: string;
  targetPopulation?: number;
  majorAuthoredTarget?: number;
  generatorVersion?: string;
  worldStartTick?: number;
}

export interface GeneratedNpcRecord {
  identity: NpcIdentity;
  profile: NpcProfile;
  schedule: NpcSchedule;
  householdKey: string;
}

export interface NpcPopulationManifestSummary {
  targetPopulation: number;
  majorAuthoredTarget: number;
  generatedPopulationTarget: number;
  worldSeed: string;
  generatorVersion: string;
  realmCounts: Record<string, number>;
}

const REALMS = [
  { id: "haven_isles", settlements: ["havenstead", "tidewatch", "moss_harbour"] },
  { id: "emberfall", settlements: ["ashford", "cinder_market", "redvale"] },
  { id: "verdant_reach", settlements: ["willowmere", "greenhollow", "ferncross"] },
  { id: "frostmarch", settlements: ["northpass", "glacier_end", "pinewatch"] },
  { id: "sunspire", settlements: ["golden_step", "sunwell", "dawnport"] },
  { id: "storm_coast", settlements: ["thunderbay", "windrest", "saltcliff"] },
  { id: "duskmere", settlements: ["gloamstead", "reedhaven", "blackfen"] },
  { id: "high_crown", settlements: ["crownfall", "stonegate", "eaglewatch"] },
  { id: "starfall", settlements: ["astral_cross", "moonbrook", "comet_ford"] },
] as const;

const GIVEN_A = ["Ari", "Bel", "Cor", "Dae", "Eli", "Fen", "Gal", "Iri", "Jor", "Ka", "Lin", "Mae", "Nor", "Ori", "Perr", "Qui", "Rin", "Syl", "Tav", "Uma", "Val", "Wen", "Xan", "Yor", "Zel"];
const GIVEN_B = ["a", "en", "ia", "or", "eth", "in", "ara", "os", "iel", "un", "is", "an"];
const FAMILY_A = ["Ash", "Bright", "Cedar", "Dawn", "Elder", "Fox", "Glen", "Hearth", "Iron", "Juniper", "Kestrel", "Lantern", "Morrow", "North", "Oak", "Pine", "Quiet", "River", "Stone", "Thorn", "Under", "Vale", "Willow", "Yarrow"];
const FAMILY_B = ["brook", "field", "mere", "ward", "well", "wick", "wood", "crest", "shore", "ford"];
const OCCUPATIONS = ["farmer", "herbalist", "carpenter", "fisher", "mason", "weaver", "merchant", "cook", "guard", "healer", "miner", "scholar", "courier", "sailor", "builder", "tanner"];
const VALUES = ["family", "craft", "honour", "curiosity", "community", "freedom", "tradition", "knowledge", "kindness", "justice"];
const FEARS = ["storms", "being_forgotten", "deep_water", "fire", "betrayal", "illness", "scarcity", "isolation"];
const PREFERENCES = ["early_mornings", "busy_markets", "quiet_evenings", "coastal_walks", "music", "old_stories", "gardening", "shared_meals"];
const ACTIVITIES = ["home", "work", "market", "community", "rest", "travel"];

function hash32(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function randomFor(seed: string): () => number {
  let state = hash32(seed) || 0x9e3779b9;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]!;
}

function makeName(random: () => number): string {
  return `${pick(GIVEN_A, random)}${pick(GIVEN_B, random)} ${pick(FAMILY_A, random)}${pick(FAMILY_B, random)}`;
}

function makePersonality(random: () => number, index: number): NpcPersonality {
  const trait = () => Math.round(random() * 100) / 100;
  const chooseTwo = (items: readonly string[]) => {
    const first = pick(items, random);
    let second = pick(items, random);
    if (items.length > 1) while (second === first) second = pick(items, random);
    return [first, second];
  };
  return {
    sociability: trait(), caution: trait(), curiosity: trait(), patience: trait(),
    generosity: trait(), ambition: trait(), honesty: trait(), riskTolerance: trait(),
    loyalty: trait(), adaptability: trait(),
    values: chooseTwo(VALUES), fears: chooseTwo(FEARS), preferences: chooseTwo(PREFERENCES),
    speechStyleId: `speech_${index % 12}`,
  };
}

function makeSchedule(npcId: NpcIdentity["id"], settlementId: NpcSettlementId, random: () => number, occupationId: string): NpcSchedule {
  const workStart = 360 + Math.floor(random() * 180);
  const workEnd = Math.min(1080, workStart + 360 + Math.floor(random() * 180));
  const primaryActivity = occupationId === "dependent" ? "home" : occupationId === "student" || occupationId === "apprentice" ? "study" : occupationId === "retired" ? "community" : "work";
  const primaryLocation = primaryActivity === "home" ? `${settlementId}:home` : primaryActivity === "study" ? `${settlementId}:school` : primaryActivity === "community" ? `${settlementId}:commons` : `${settlementId}:work`;
  const blocks: NpcScheduleBlock[] = [
    { id: "morning_home", activityId: "home", locationId: `${settlementId}:home`, startMinute: 0, endMinute: workStart, priority: 2, interruptible: true, requiredRoleTags: [] },
    { id: "daily_primary", activityId: primaryActivity, locationId: primaryLocation, startMinute: workStart, endMinute: workEnd, priority: 5, interruptible: true, requiredRoleTags: [occupationId] },
    { id: "evening_social", activityId: "community", locationId: `${settlementId}:commons`, startMinute: workEnd, endMinute: 1260, priority: 3, interruptible: true, requiredRoleTags: [] },
    { id: "night_rest", activityId: "rest", locationId: `${settlementId}:home`, startMinute: 1260, endMinute: 1440, priority: 4, interruptible: false, requiredRoleTags: [] },
  ];
  return { npcId, timezoneRegionId: String(settlementId), blocks, exceptionIds: [], version: 1 };
}

/**
 * Produces a stable stream so callers can process 90k inhabitants in bounded
 * batches instead of allocating the entire population in one operation.
 * Authored major NPCs are reserved and supplied by the handcrafted content layer.
 */
export function* generateNpcPopulation(config: NpcPopulationConfig): Generator<GeneratedNpcRecord> {
  const target = config.targetPopulation ?? 90_000;
  const authored = config.majorAuthoredTarget ?? 900;
  if (!config.worldSeed.trim()) throw new Error("worldSeed is required");
  if (!Number.isSafeInteger(target) || target < 1) throw new Error("targetPopulation must be a positive safe integer");
  if (!Number.isSafeInteger(authored) || authored < 0 || authored > target) throw new Error("majorAuthoredTarget must be between zero and targetPopulation");

  const generatedCount = target - authored;
  const householdCounts = new Map<string, number>();
  for (let index = 0; index < generatedCount; index += 1) {
    const npcKey = `population:${index.toString().padStart(6, "0")}`;
    const seed = stableNpcSeed(config.worldSeed, npcKey);
    const random = randomFor(seed);
    const realm = REALMS[index % REALMS.length]!;
    const settlementName = realm.settlements[Math.floor(random() * realm.settlements.length)]!;
    const realmId = realm.id as NpcRealmId;
    const settlementId = settlementName as NpcSettlementId;
    const householdRegionKey = `${realm.id}:${settlementName}`;
    const householdMemberIndex = householdCounts.get(householdRegionKey) ?? 0;
    householdCounts.set(householdRegionKey, householdMemberIndex + 1);
    const householdKey = `household_${realm.id}_${settlementName}_${Math.floor(householdMemberIndex / 4).toString(36)}`;
    const id = `npc_${seed}_${index.toString(36)}` as NpcIdentity["id"];
    const age = Math.floor(random() * 86);
    const lifeStage = age < 2 ? "infant" : age < 13 ? "child" : age < 18 ? "teen" : age >= 66 ? "elder" : "adult";
    const occupationId = age < 6 ? "dependent" : age < 13 ? "student" : age < 18 ? "apprentice" : age >= 70 ? "retired" : pick(OCCUPATIONS, random());
    const personality = makePersonality(random, index);
    const goals: NpcLifeGoal[] = [
      { id: `${id}_goal_family`, category: "family", descriptionKey: "goal_support_household", priority: 1, status: "active", createdAtWorldTick: config.worldStartTick ?? 0 },
      { id: `${id}_goal_profession`, category: "profession", descriptionKey: occupationId === "student" || occupationId === "apprentice" || occupationId === "dependent" ? "goal_grow_and_learn" : `goal_master_${occupationId}`, priority: 2, status: "active", createdAtWorldTick: config.worldStartTick ?? 0 },
    ];
    const identity: NpcIdentity = {
      id, canonicalName: makeName(random), locale: "novara_common", lifeStage, ageBand: age < 2 ? "infant" : age < 13 ? "child" : age < 18 ? "teen" : age < 25 ? "young_adult" : age < 45 ? "adult" : age < 66 ? "mature" : "elder",
      realmId, originSettlementId: settlementId, currentSettlementId: settlementId,
      householdId: householdKey as NpcIdentity["householdId"],
      importance: "individual_population", createdAtWorldTick: config.worldStartTick ?? 0,
      schemaVersion: 1, generatorVersion: config.generatorVersion ?? "population-v1", identitySeed: seed,
    };
    const profile: NpcProfile = {
      npcId: id, personality,
      appearance: {
        seed, bodyArchetypeId: `body_${index % 8}`, faceVariationId: `face_${index % 128}`,
        hairStyleId: `hair_${index % 24}`, distinguishingFeatureIds: [`feature_${index % 32}`],
        clothingSetId: `clothing_${realm.id}_${index % 16}`, climateProfileId: `climate_${realm.id}`,
      },
      occupationId, skillLevels: { [occupationId]: Math.round(random() * 40) / 10 },
      affiliations: [`community_${settlementName}`], goals,
      biographyKey: `bio_${occupationId}_${index % 64}`, knowledgeDomainIds: [`domain_${realm.id}`, `trade_${occupationId}`],
    };
    yield { identity, profile, schedule: makeSchedule(id, settlementId, random, occupationId), householdKey };
  }
}

/** Computes counts without creating 90k objects. */
export function summarizeNpcPopulation(config: NpcPopulationConfig): NpcPopulationManifestSummary {
  const target = config.targetPopulation ?? 90_000;
  const authored = config.majorAuthoredTarget ?? 900;
  if (!config.worldSeed.trim()) throw new Error("worldSeed is required");
  if (!Number.isSafeInteger(target) || target < 1 || !Number.isSafeInteger(authored) || authored < 0 || authored > target) {
    throw new Error("Invalid population targets");
  }
  const generated = target - authored;
  const realmCounts: Record<string, number> = {};
  REALMS.forEach((realm, index) => {
    const remaining = Math.max(0, Math.floor((generated - 1 - index) / REALMS.length) + 1);
    realmCounts[realm.id] = remaining;
  });
  return {
    targetPopulation: target,
    majorAuthoredTarget: authored,
    generatedPopulationTarget: generated,
    worldSeed: config.worldSeed,
    generatorVersion: config.generatorVersion ?? "population-v1",
    realmCounts,
  };
}

/** Utility for deterministic offline preview tools; not a runtime persistence API. */
export function takeNpcPopulationBatch(config: NpcPopulationConfig, offset: number, limit: number): GeneratedNpcRecord[] {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 0) {
    throw new Error("offset and limit must be non-negative safe integers");
  }
  const batch: GeneratedNpcRecord[] = [];
  let index = 0;
  for (const record of generateNpcPopulation(config)) {
    if (index >= offset && batch.length < limit) batch.push(record);
    if (batch.length >= limit) break;
    index += 1;
  }
  return batch;
}
