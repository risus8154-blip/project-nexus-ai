import { describe, expect, it } from "vitest";
import {
  applyFamilyLifecycleEvent,
  createEmptyFamilyLifecycleState,
  type FamilyLifecycleEvent,
} from "./npcFamilyLifecycle";
import type { NpcId, NpcLifeStage } from "./npcPopulationContracts";

const ids = ["parent-a", "parent-b", "child-a", "child-b", "elder-a"] as NpcId[];
const facts = { lifeStageByNpcId: new Map<NpcId, NpcLifeStage>([
  [ids[0]!, "adult"], [ids[1]!, "adult"], [ids[2]!, "child"], [ids[3]!, "infant"], [ids[4]!, "elder"],
]) };
const empty = createEmptyFamilyLifecycleState();

function apply(state: typeof empty, event: FamilyLifecycleEvent) {
  return applyFamilyLifecycleEvent(state, event, facts);
}

describe("NOVARA NPC family lifecycle", () => {
  it("records birth/adoption parentage with event provenance", () => {
    const result = apply(empty, {
      id: "birth-1", idempotencyKey: "birth:child-a", type: "birth",
      childNpcId: ids[2]!, parentNpcIds: [ids[0]!, ids[1]!], worldTick: 10,
    });
    expect(result.applied).toBe(true);
    expect(result.state.bonds).toHaveLength(2);
    expect(result.state.bonds.every((bond) => bond.kind === "parent" && bond.evidenceEventIds[0] === "birth-1")).toBe(true);
  });

  it("rejects a family cycle and a child as a parent", () => {
    const first = apply(empty, {
      id: "birth-2", idempotencyKey: "birth:child-b", type: "birth",
      childNpcId: ids[3]!, parentNpcIds: [ids[0]!], worldTick: 1,
    });
    const cycle = apply(first.state, {
      id: "adopt-2", idempotencyKey: "adopt:parent-a", type: "adoption",
      childNpcId: ids[0]!, parentNpcIds: [ids[3]!], worldTick: 2,
    });
    expect(cycle.applied).toBe(false);
    expect(cycle.reason).toBe("invalid_family");
  });

  it("starts and ends partnerships without erasing relationship history", () => {
    const started = apply(empty, {
      id: "pair-1", idempotencyKey: "pair:start", type: "partnership_started",
      firstNpcId: ids[0]!, secondNpcId: ids[1]!, worldTick: 5,
    });
    expect(started.state.bonds.filter((bond) => bond.status === "active")).toHaveLength(2);
    const ended = apply(started.state, {
      id: "pair-2", idempotencyKey: "pair:end", type: "partnership_ended",
      firstNpcId: ids[0]!, secondNpcId: ids[1]!, worldTick: 9,
    });
    expect(ended.state.bonds).toHaveLength(2);
    expect(ended.state.bonds.every((bond) => bond.status === "ended" && bond.endedAtWorldTick === 9)).toBe(true);
  });

  it("archives bonds on death and blocks future family events for the deceased", () => {
    const partnered = apply(empty, {
      id: "pair-3", idempotencyKey: "pair:3", type: "partnership_started",
      firstNpcId: ids[0]!, secondNpcId: ids[1]!, worldTick: 1,
    });
    const death = apply(partnered.state, {
      id: "death-1", idempotencyKey: "death:parent-a", type: "death",
      npcId: ids[0]!, worldTick: 2,
    });
    expect(death.state.deceasedNpcIds).toContain(ids[0]);
    expect(death.state.bonds.every((bond) => bond.status === "archived")).toBe(true);
    const later = apply(death.state, {
      id: "pair-4", idempotencyKey: "pair:4", type: "partnership_started",
      firstNpcId: ids[0]!, secondNpcId: ids[4]!, worldTick: 3,
    });
    expect(later.reason).toBe("deceased");
  });

  it("is idempotent and rejects backwards world time", () => {
    const event: FamilyLifecycleEvent = {
      id: "guard-1", idempotencyKey: "guard:1", type: "guardianship_started",
      childNpcId: ids[2]!, guardianNpcId: ids[4]!, worldTick: 7,
    };
    const first = apply(empty, event);
    const duplicate = apply(first.state, { ...event, id: "guard-retry" });
    const backwards = apply(first.state, { ...event, id: "guard-2", idempotencyKey: "guard:2", worldTick: 6 });
    expect(duplicate.reason).toBe("duplicate");
    expect(backwards.reason).toBe("invalid_tick");
    expect(first.state.bonds).toHaveLength(1);
  });

  it("preserves family bonds across migration events", () => {
    const born = apply(empty, {
      id: "birth-5", idempotencyKey: "birth:5", type: "birth",
      childNpcId: ids[2]!, parentNpcIds: [ids[0]!], worldTick: 3,
    });
    const migrated = apply(born.state, {
      id: "move-1", idempotencyKey: "move:child-a", type: "migration",
      npcId: ids[2]!, worldTick: 4,
    });
    expect(migrated.state.bonds).toEqual(born.state.bonds);
  });
});
