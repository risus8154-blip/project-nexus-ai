import { describe, expect, it } from "vitest";
import type { NpcLifeEvent } from "./npcPopulationContracts";
import {
  appendNpcLifeEvent,
  calculateNpcAgeYears,
  selectNpcDialogueMemories,
  type NpcLifeHistoryState,
} from "./npcLifeHistory";

const emptyState: NpcLifeHistoryState = {
  events: [],
  memories: [],
  processedIdempotencyKeys: [],
  version: 0,
};

function event(overrides: Partial<NpcLifeEvent> = {}): NpcLifeEvent {
  return {
    id: "event-001" as NpcLifeEvent["id"],
    idempotencyKey: "player:action:001",
    type: "relationship_changed",
    subjectNpcId: "npc_mira" as NpcLifeEvent["subjectNpcId"],
    actorNpcId: "npc_tovan" as NpcLifeEvent["actorNpcId"],
    relatedNpcIds: ["npc_tovan" as NpcLifeEvent["subjectNpcId"]],
    worldTick: 120,
    regionId: "haven_isles",
    source: "player_action",
    payload: { emotionalWeight: 0.9, confidence: 1, visibility: "private", trustDelta: 0.2 },
    schemaVersion: 1,
    ...overrides,
  };
}

describe("NOVARA NPC life history and memory engine", () => {
  it("appends an event and derives a private memory", () => {
    const result = appendNpcLifeEvent(emptyState, event());
    expect(result.duplicate).toBe(false);
    expect(result.memoryCreated).toBe(true);
    expect(result.state.events).toHaveLength(1);
    expect(result.state.memories[0]?.ownerNpcId).toBe("npc_mira");
    expect(result.state.memories[0]?.visibility).toBe("private");
    expect(result.state.version).toBe(1);
  });

  it("is idempotent when the same action is retried", () => {
    const first = appendNpcLifeEvent(emptyState, event());
    const second = appendNpcLifeEvent(first.state, event({ id: "event-duplicate" as NpcLifeEvent["id"] }));
    expect(second.duplicate).toBe(true);
    expect(second.state).toBe(first.state);
    expect(second.state.events).toHaveLength(1);
  });

  it("does not store low-emotion routine memories", () => {
    const result = appendNpcLifeEvent(emptyState, event({
      type: "goal_changed",
      payload: { emotionalWeight: 0.1 },
    }));
    expect(result.state.events).toHaveLength(1);
    expect(result.memoryCreated).toBe(false);
    expect(result.state.memories).toHaveLength(0);
  });

  it("retains important relationship memories over routine memories", () => {
    const first = appendNpcLifeEvent(emptyState, event({
      payload: { emotionalWeight: 0.95 },
    }));
    const second = appendNpcLifeEvent(first.state, event({
      id: "event-002" as NpcLifeEvent["id"],
      idempotencyKey: "player:action:002",
      type: "goal_changed",
      payload: { emotionalWeight: 0.1 },
      worldTick: 121,
    }));
    expect(second.state.memories.some((memory) => memory.id === "memory:event-001")).toBe(true);
    expect(second.state.memories.some((memory) => memory.id === "memory:event-002")).toBe(false);
  });

  it("selects memories belonging only to the requested NPC", () => {
    const first = appendNpcLifeEvent(emptyState, event());
    const other = appendNpcLifeEvent(first.state, event({
      id: "event-003" as NpcLifeEvent["id"],
      idempotencyKey: "npc:other:003",
      subjectNpcId: "npc_tovan" as NpcLifeEvent["subjectNpcId"],
      worldTick: 130,
    }));
    const selected = selectNpcDialogueMemories(other.state.memories, {
      npcId: "npc_mira" as NpcLifeEvent["subjectNpcId"],
      relatedNpcIds: ["npc_tovan"],
      maxItems: 4,
    });
    expect(selected).toHaveLength(1);
    expect(selected[0]?.ownerNpcId).toBe("npc_mira");
  });

  it("bounds dialogue memory context to 32 items", () => {
    let state = emptyState;
    for (let index = 0; index < 40; index += 1) {
      state = appendNpcLifeEvent(state, event({
        id: `event-${index}` as NpcLifeEvent["id"],
        idempotencyKey: `action-${index}`,
        worldTick: 100 + index,
      })).state;
    }
    expect(selectNpcDialogueMemories(state.memories, {
      npcId: "npc_mira" as NpcLifeEvent["subjectNpcId"],
      maxItems: 100,
    })).toHaveLength(32);
  });

  it("calculates completed world-years and rejects invalid clocks", () => {
    expect(calculateNpcAgeYears(100, 365, 100)).toBe(2);
    expect(() => calculateNpcAgeYears(200, 100, 100)).toThrow();
    expect(() => calculateNpcAgeYears(0, 10, 0)).toThrow();
  });
});
