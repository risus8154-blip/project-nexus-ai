import type {
  NpcEventId,
  NpcLifeEvent,
  NpcMemory,
  NpcMemoryKind,
  NpcMemoryVisibility,
} from "./npcPopulationContracts";

export interface NpcMemoryDraft {
  ownerNpcId: NpcMemory["ownerNpcId"];
  kind: NpcMemoryKind;
  summaryKey: string;
  sourceEventId: NpcEventId;
  sourceNpcId?: NpcMemory["sourceNpcId"];
  confidence: number;
  emotionalWeight: number;
  visibility: NpcMemoryVisibility;
  occurredAtWorldTick: number;
  relatedNpcIds?: NpcMemory["relatedNpcIds"];
  facts?: NpcMemory["facts"];
}

export interface NpcMemoryPolicy {
  maxCritical: number;
  maxLongTerm: number;
  maxRoutine: number;
  routineMinimumEmotionalWeight: number;
}

export const DEFAULT_NPC_MEMORY_POLICY: NpcMemoryPolicy = {
  maxCritical: 128,
  maxLongTerm: 512,
  maxRoutine: 64,
  routineMinimumEmotionalWeight: 0.35,
};

export interface NpcLifeHistoryState {
  events: NpcLifeEvent[];
  memories: NpcMemory[];
  processedIdempotencyKeys: string[];
  version: number;
}

export interface NpcLifeHistoryAppendResult {
  state: NpcLifeHistoryState;
  duplicate: boolean;
  memoryCreated: boolean;
}

const EVENT_MEMORY_KIND: Partial<Record<NpcLifeEvent["type"], NpcMemoryKind>> = {
  relationship_changed: "relationship",
  job_lost: "work",
  employment_changed: "work",
  marriage: "relationship",
  family_dispute: "conflict",
  friendship_formed: "relationship",
  migration: "personal",
  business_opened: "work",
  business_closed: "work",
  work_completed: "work",
  trade_committed: "trade",
  goal_changed: "personal",
  world_event_witnessed: "world_event",
  story_flag_changed: "quest",
  item_transferred: "trade",
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function memoryRetention(kind: NpcMemoryKind, emotionalWeight: number): NpcMemory["retention"] {
  if (kind === "promise" || kind === "conflict" || kind === "quest") return "critical";
  if (kind === "relationship" || kind === "world_event" || kind === "trade" || kind === "work") return "long_term";
  return emotionalWeight >= 0.8 ? "long_term" : "routine";
}

function applyMemoryPolicy(memories: NpcMemory[], policy: NpcMemoryPolicy): NpcMemory[] {
  const limits: Record<NpcMemory["retention"], number> = {
    critical: policy.maxCritical,
    long_term: policy.maxLongTerm,
    routine: policy.maxRoutine,
  };
  const retained: NpcMemory[] = [];
  for (const tier of ["critical", "long_term", "routine"] as const) {
    const candidates = memories
      .filter((memory) => memory.retention === tier)
      .sort((a, b) =>
        b.emotionalWeight - a.emotionalWeight ||
        b.occurredAtWorldTick - a.occurredAtWorldTick ||
        a.id.localeCompare(b.id),
      );
    retained.push(...candidates.slice(0, Math.max(0, limits[tier])));
  }
  return retained.sort((a, b) => a.recordedAtWorldTick - b.recordedAtWorldTick || a.id.localeCompare(b.id));
}

/**
 * Appends one authoritative life event idempotently and derives a memory
 * candidate. The caller must persist the returned state transactionally.
 */
export function appendNpcLifeEvent(
  current: NpcLifeHistoryState,
  event: NpcLifeEvent,
  policy: NpcMemoryPolicy = DEFAULT_NPC_MEMORY_POLICY,
): NpcLifeHistoryAppendResult {
  if (!event.id || !event.idempotencyKey || !event.subjectNpcId) {
    throw new Error("NPC life event requires id, idempotencyKey and subjectNpcId");
  }
  if (!Number.isSafeInteger(event.worldTick) || event.worldTick < 0) {
    throw new Error("NPC life event worldTick must be a non-negative safe integer");
  }
  if (current.processedIdempotencyKeys.includes(event.idempotencyKey)) {
    return { state: current, duplicate: true, memoryCreated: false };
  }

  const nextEvents = [...current.events, event];
  const kind = EVENT_MEMORY_KIND[event.type];
  let nextMemories = current.memories;
  let memoryCreated = false;

  if (kind) {
    const emotionalWeight = clamp01(
      typeof event.payload.emotionalWeight === "number" ? event.payload.emotionalWeight : 0.5,
    );
    const confidence = clamp01(
      typeof event.payload.confidence === "number" ? event.payload.confidence : 0.9,
    );
    const visibility: NpcMemoryVisibility =
      event.payload.visibility === "public" || event.payload.visibility === "shareable"
        ? event.payload.visibility
        : "private";
    const draft: NpcMemoryDraft = {
      ownerNpcId: event.subjectNpcId,
      kind,
      summaryKey: `memory.${event.type}`,
      sourceEventId: event.id,
      ...(event.actorNpcId ? { sourceNpcId: event.actorNpcId } : {}),
      confidence,
      emotionalWeight,
      visibility,
      occurredAtWorldTick: event.worldTick,
      relatedNpcIds: event.relatedNpcIds,
      facts: Object.fromEntries(
        Object.entries(event.payload).filter((entry): entry is [string, string | number | boolean] =>
          typeof entry[1] === "string" || typeof entry[1] === "number" || typeof entry[1] === "boolean",
        ),
      ),
    };
    const retention = memoryRetention(draft.kind, draft.emotionalWeight);
    if (retention !== "routine" || draft.emotionalWeight >= policy.routineMinimumEmotionalWeight) {
      const memory: NpcMemory = {
        id: `memory:${event.id}`,
        ownerNpcId: draft.ownerNpcId,
        kind: draft.kind,
        summaryKey: draft.summaryKey,
        sourceEventId: draft.sourceEventId,
        ...(draft.sourceNpcId ? { sourceNpcId: draft.sourceNpcId } : {}),
        confidence: draft.confidence,
        emotionalWeight: draft.emotionalWeight,
        visibility: draft.visibility,
        occurredAtWorldTick: draft.occurredAtWorldTick,
        recordedAtWorldTick: event.worldTick,
        retention,
        relatedNpcIds: draft.relatedNpcIds ?? [],
        facts: draft.facts ?? {},
      };
      nextMemories = applyMemoryPolicy([...current.memories, memory], policy);
      memoryCreated = nextMemories.some((item) => item.id === memory.id);
    }
  }

  return {
    state: {
      events: nextEvents,
      memories: nextMemories,
      processedIdempotencyKeys: [...current.processedIdempotencyKeys, event.idempotencyKey],
      version: current.version + 1,
    },
    duplicate: false,
    memoryCreated,
  };
}

/** Selects a small, privacy-safe memory context for NPC dialogue. */
export function selectNpcDialogueMemories(
  memories: readonly NpcMemory[],
  options: {
    npcId: NpcMemory["ownerNpcId"];
    relatedNpcIds?: readonly string[];
    maxItems?: number;
    includeShareable?: boolean;
  },
): NpcMemory[] {
  const related = new Set(options.relatedNpcIds ?? []);
  const maxItems = Math.max(0, Math.min(32, options.maxItems ?? 8));
  return memories
    .filter((memory) => memory.ownerNpcId === options.npcId)
    .filter((memory) => memory.visibility === "private" || options.includeShareable === true)
    .sort((a, b) => {
      const aRelated = a.relatedNpcIds.some((id) => related.has(id)) ? 1 : 0;
      const bRelated = b.relatedNpcIds.some((id) => related.has(id)) ? 1 : 0;
      return bRelated - aRelated ||
        b.emotionalWeight - a.emotionalWeight ||
        b.occurredAtWorldTick - a.occurredAtWorldTick;
    })
    .slice(0, maxItems);
}

/** Returns the age in completed world-years; caller supplies world calendar scale. */
export function calculateNpcAgeYears(birthWorldTick: number, currentWorldTick: number, ticksPerWorldYear: number): number {
  if (![birthWorldTick, currentWorldTick, ticksPerWorldYear].every(Number.isSafeInteger) ||
      birthWorldTick < 0 || currentWorldTick < birthWorldTick || ticksPerWorldYear < 1) {
    throw new Error("Invalid world age inputs");
  }
  return Math.floor((currentWorldTick - birthWorldTick) / ticksPerWorldYear);
}
