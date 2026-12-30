/**
 * NOVARA persistent NPC population contracts.
 *
 * These are additive, data-only contracts for the future 90,000-inhabitant
 * simulation. They do not create NPCs, write to storage, or grant client
 * authority. Server services remain authoritative for all durable state.
 */

export type NpcId = string & { readonly __brand: "NpcId" };
export type NpcEventId = string & { readonly __brand: "NpcEventId" };
export type NpcHouseholdId = string & { readonly __brand: "NpcHouseholdId" };
export type NpcSettlementId = string & { readonly __brand: "NpcSettlementId" };
export type NpcRealmId = string & { readonly __brand: "NpcRealmId" };

export type NpcSimulationTier = "near" | "regional" | "distant" | "dormant";
export type NpcLifeStage = "infant" | "child" | "teen" | "adult" | "elder";
export type NpcImportance = "major_authored" | "individual_population";
export type NpcMemoryVisibility = "private" | "shareable" | "public";
export type NpcMemoryKind =
  | "personal"
  | "relationship"
  | "work"
  | "trade"
  | "quest"
  | "world_event"
  | "promise"
  | "conflict";

export interface NpcPersonality {
  sociability: number;
  caution: number;
  curiosity: number;
  patience: number;
  generosity: number;
  ambition: number;
  honesty: number;
  riskTolerance: number;
  loyalty: number;
  adaptability: number;
  values: string[];
  fears: string[];
  preferences: string[];
  speechStyleId: string;
}

export interface NpcAppearanceSeed {
  seed: string;
  bodyArchetypeId: string;
  faceVariationId: string;
  hairStyleId: string;
  distinguishingFeatureIds: string[];
  clothingSetId: string;
  climateProfileId: string;
}

export interface NpcLifeGoal {
  id: string;
  category: "personal" | "family" | "profession" | "community" | "faction" | "story";
  descriptionKey: string;
  priority: number;
  status: "active" | "paused" | "completed" | "abandoned";
  createdAtWorldTick: number;
}

export interface NpcIdentity {
  id: NpcId;
  canonicalName: string;
  pronunciationKey?: string;
  locale: string;
  lifeStage: NpcLifeStage;
  ageBand: string;
  realmId: NpcRealmId;
  originSettlementId: NpcSettlementId;
  currentSettlementId: NpcSettlementId;
  householdId?: NpcHouseholdId;
  importance: NpcImportance;
  createdAtWorldTick: number;
  schemaVersion: number;
  generatorVersion: string;
  identitySeed: string;
}

export interface NpcProfile {
  npcId: NpcId;
  personality: NpcPersonality;
  appearance: NpcAppearanceSeed;
  occupationId: string;
  employerId?: string;
  skillLevels: Record<string, number>;
  affiliations: string[];
  goals: NpcLifeGoal[];
  biographyKey: string;
  knowledgeDomainIds: string[];
}

export type NpcRelationshipType =
  | "parent"
  | "child"
  | "sibling"
  | "guardian"
  | "dependant"
  | "partner"
  | "friend"
  | "rival"
  | "mentor"
  | "student"
  | "colleague"
  | "neighbour"
  | "employer"
  | "employee"
  | "faction_ally"
  | "faction_opponent";

export interface NpcRelationship {
  id: string;
  fromNpcId: NpcId;
  toNpcId: NpcId;
  type: NpcRelationshipType;
  trust: number;
  respect: number;
  affection: number;
  fear: number;
  debt: number;
  status: "active" | "strained" | "severed" | "archived";
  evidenceEventIds: NpcEventId[];
  updatedAtWorldTick: number;
}

export interface NpcMemory {
  id: string;
  ownerNpcId: NpcId;
  kind: NpcMemoryKind;
  summaryKey: string;
  sourceEventId: NpcEventId;
  sourceNpcId?: NpcId;
  confidence: number;
  emotionalWeight: number;
  visibility: NpcMemoryVisibility;
  occurredAtWorldTick: number;
  recordedAtWorldTick: number;
  retention: "critical" | "long_term" | "routine";
  relatedNpcIds: NpcId[];
  facts: Record<string, string | number | boolean>;
}

export interface NpcScheduleBlock {
  id: string;
  activityId: string;
  locationId: string;
  startMinute: number;
  endMinute: number;
  priority: number;
  interruptible: boolean;
  requiredRoleTags: string[];
}

export interface NpcSchedule {
  npcId: NpcId;
  timezoneRegionId: string;
  blocks: NpcScheduleBlock[];
  exceptionIds: string[];
  version: number;
}

export interface NpcNeeds {
  energy: number;
  hunger: number;
  social: number;
  safety: number;
  health: number;
  lastUpdatedWorldTick: number;
}

export interface NpcLocationState {
  settlementId: NpcSettlementId;
  cellId: string;
  locationId: string;
  position: { x: number; y: number; z: number };
  activityId: string;
  destinationId?: string;
  travelStartedAtWorldTick?: number;
  expectedArrivalWorldTick?: number;
}

export interface NpcInventoryReference {
  inventoryId: string;
  capacitySlots: number;
  itemCount: number;
  version: number;
  // Item quantities and provenance are stored server-side, never trusted from clients.
}

export interface NpcRuntimeState {
  npcId: NpcId;
  tier: NpcSimulationTier;
  location: NpcLocationState;
  needs: NpcNeeds;
  inventory: NpcInventoryReference;
  currentGoalId?: string;
  lastSimulatedWorldTick: number;
  checkpointVersion: number;
}

export type NpcEventType =
  | "schedule_activity_started"
  | "schedule_activity_completed"
  | "travel_started"
  | "travel_arrived"
  | "work_completed"
  | "relationship_changed"
  | "memory_recorded"
  | "item_transferred"
  | "trade_committed"
  | "goal_changed"
  | "injury_recorded"
  | "home_changed"
  | "employment_changed"
  | "job_lost"
  | "marriage"
  | "family_dispute"
  | "friendship_formed"
  | "migration"
  | "business_opened"
  | "business_closed"
  | "world_event_witnessed"
  | "story_flag_changed";

export interface NpcLifeEvent {
  id: NpcEventId;
  idempotencyKey: string;
  type: NpcEventType;
  subjectNpcId: NpcId;
  actorNpcId?: NpcId;
  relatedNpcIds: NpcId[];
  worldTick: number;
  regionId: string;
  source: "simulation" | "player_action" | "world_system" | "authored_story";
  payload: Record<string, string | number | boolean | null>;
  schemaVersion: number;
}

export interface NpcHousehold {
  id: NpcHouseholdId;
  settlementId: NpcSettlementId;
  homeLocationId: string;
  memberNpcIds: NpcId[];
  householdRoleByNpcId: Record<string, string>;
  sharedHistoryEventIds: NpcEventId[];
  version: number;
}

export interface NpcKnowledgeFact {
  factId: string;
  subjectId: string;
  factKey: string;
  value: string;
  sourceEventId: NpcEventId;
  learnedAtWorldTick: number;
  confidence: number;
  expiresAtWorldTick?: number;
}

export interface NpcDialogueContext {
  npcId: NpcId;
  playerId: string;
  relationshipSummary: string[];
  currentActivityId: string;
  currentLocationId: string;
  knownFacts: NpcKnowledgeFact[];
  relevantMemoryIds: string[];
  permittedIntentIds: string[];
  worldTick: number;
}

export type NpcActionIntent =
  | { kind: "trade_quote"; itemId: string; quantity: number; side: "buy" | "sell" }
  | { kind: "accept_work_order"; workOrderId: string }
  | { kind: "submit_work_order"; workOrderId: string; deliveryReference: string }
  | { kind: "start_quest"; questId: string }
  | { kind: "request_service"; serviceId: string };

export interface NpcActionResult {
  accepted: boolean;
  reasonCode?: string;
  serverTransactionId?: string;
  displayMessageKey: string;
}

export interface NpcPopulationManifest {
  manifestVersion: number;
  generatorVersion: string;
  worldSeed: string;
  targetPopulation: number;
  majorAuthoredTarget: number;
  generatedPopulationTarget: number;
  realmCounts: Record<string, number>;
  createdAtIso: string;
  checksum: string;
}

export interface NpcSimulationBudget {
  maxNearActors: number;
  maxRegionalEventsPerSecond: number;
  maxDistantEventsPerBatch: number;
  checkpointIntervalWorldTicks: number;
  maxDialogueContextMemories: number;
}

/** Validate finite normalized personality values before persistence. */
export function isValidNpcPersonality(value: NpcPersonality): boolean {
  const traits = [
    value.sociability,
    value.caution,
    value.curiosity,
    value.patience,
    value.generosity,
    value.ambition,
    value.honesty,
    value.riskTolerance,
    value.loyalty,
    value.adaptability,
  ];
  return traits.every((trait) => Number.isFinite(trait) && trait >= 0 && trait <= 1)
    && Array.isArray(value.values)
    && Array.isArray(value.fears)
    && Array.isArray(value.preferences)
    && typeof value.speechStyleId === "string"
    && value.speechStyleId.length > 0;
}

/** A deterministic, non-cryptographic seed helper for reproducible content generation only. */
export function stableNpcSeed(worldSeed: string, npcKey: string): string {
  const input = `${worldSeed}:${npcKey}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
