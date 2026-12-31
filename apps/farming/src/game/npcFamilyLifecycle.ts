import type { NpcId, NpcLifeStage } from "./npcPopulationContracts";

export type FamilyBondKind = "parent" | "guardian" | "partner";
export type FamilyBondStatus = "active" | "ended" | "archived";

export interface FamilyBond {
  id: string;
  fromNpcId: NpcId;
  toNpcId: NpcId;
  kind: FamilyBondKind;
  status: FamilyBondStatus;
  startedAtWorldTick: number;
  endedAtWorldTick?: number;
  evidenceEventIds: string[];
}

export type FamilyLifecycleEvent =
  | { id: string; idempotencyKey: string; type: "birth" | "adoption"; childNpcId: NpcId; parentNpcIds: NpcId[]; worldTick: number }
  | { id: string; idempotencyKey: string; type: "guardianship_started"; childNpcId: NpcId; guardianNpcId: NpcId; worldTick: number }
  | { id: string; idempotencyKey: string; type: "partnership_started"; firstNpcId: NpcId; secondNpcId: NpcId; worldTick: number }
  | { id: string; idempotencyKey: string; type: "partnership_ended"; firstNpcId: NpcId; secondNpcId: NpcId; worldTick: number }
  | { id: string; idempotencyKey: string; type: "death" | "migration"; npcId: NpcId; worldTick: number };

export interface FamilyLifecycleState {
  bonds: FamilyBond[];
  appliedEventKeys: string[];
  deceasedNpcIds: NpcId[];
  lastWorldTick: number;
}

export interface FamilyNpcFacts {
  lifeStageByNpcId: ReadonlyMap<NpcId, NpcLifeStage>;
}

export interface FamilyLifecycleResult {
  state: FamilyLifecycleState;
  applied: boolean;
  reason?: "duplicate" | "invalid_tick" | "unknown_npc" | "invalid_family" | "deceased";
}

/**
 * Applies a validated family event to a pure state snapshot.
 * Callers must authenticate the event and persist state atomically server-side.
 */
export function applyFamilyLifecycleEvent(
  current: FamilyLifecycleState,
  event: FamilyLifecycleEvent,
  facts: FamilyNpcFacts,
): FamilyLifecycleResult {
  if (current.appliedEventKeys.includes(event.idempotencyKey)) return { state: current, applied: false, reason: "duplicate" };
  if (!Number.isSafeInteger(event.worldTick) || event.worldTick < current.lastWorldTick) return { state: current, applied: false, reason: "invalid_tick" };

  const involved = event.type === "birth" || event.type === "adoption"
    ? [event.childNpcId, ...event.parentNpcIds]
    : event.type === "guardianship_started"
      ? [event.childNpcId, event.guardianNpcId]
      : event.type === "partnership_started" || event.type === "partnership_ended"
        ? [event.firstNpcId, event.secondNpcId]
        : [event.npcId];

  if (involved.some((id) => !facts.lifeStageByNpcId.has(id))) return { state: current, applied: false, reason: "unknown_npc" };
  if (involved.some((id) => current.deceasedNpcIds.includes(id))) return { state: current, applied: false, reason: "deceased" };

  const bonds = current.bonds.map((bond) => ({ ...bond, evidenceEventIds: [...bond.evidenceEventIds] }));
  const addBond = (fromNpcId: NpcId, toNpcId: NpcId, kind: FamilyBondKind) => {
    const id = bondId(fromNpcId, toNpcId, kind);
    if (bonds.some((bond) => bond.id === id && bond.status === "active")) return false;
    bonds.push({ id, fromNpcId, toNpcId, kind, status: "active", startedAtWorldTick: event.worldTick, evidenceEventIds: [event.id] });
    return true;
  };

  switch (event.type) {
    case "birth":
    case "adoption": {
      if (event.parentNpcIds.length < 1 || event.parentNpcIds.length > 2 ||
          new Set(event.parentNpcIds).size !== event.parentNpcIds.length ||
          event.parentNpcIds.includes(event.childNpcId) ||
          !["infant", "child"].includes(facts.lifeStageByNpcId.get(event.childNpcId) ?? "")) {
        return { state: current, applied: false, reason: "invalid_family" };
      }
      if (event.parentNpcIds.some((id) => ["infant", "child", "teen"].includes(facts.lifeStageByNpcId.get(id) ?? ""))) {
        return { state: current, applied: false, reason: "invalid_family" };
      }
      for (const parentId of event.parentNpcIds) {
        if (hasAncestorPath(bonds, event.childNpcId, parentId)) return { state: current, applied: false, reason: "invalid_family" };
        addBond(parentId, event.childNpcId, "parent");
      }
      break;
    }
    case "guardianship_started": {
      if (event.childNpcId === event.guardianNpcId ||
          !["infant", "child", "teen"].includes(facts.lifeStageByNpcId.get(event.childNpcId) ?? "") ||
          ["infant", "child", "teen"].includes(facts.lifeStageByNpcId.get(event.guardianNpcId) ?? "")) {
        return { state: current, applied: false, reason: "invalid_family" };
      }
      addBond(event.guardianNpcId, event.childNpcId, "guardian");
      break;
    }
    case "partnership_started": {
      if (event.firstNpcId === event.secondNpcId ||
          ["infant", "child", "teen"].includes(facts.lifeStageByNpcId.get(event.firstNpcId) ?? "") ||
          ["infant", "child", "teen"].includes(facts.lifeStageByNpcId.get(event.secondNpcId) ?? "") ||
          bonds.some((bond) => bond.kind === "partner" && bond.status === "active" &&
            ((bond.fromNpcId === event.firstNpcId && bond.toNpcId === event.secondNpcId) ||
             (bond.fromNpcId === event.secondNpcId && bond.toNpcId === event.firstNpcId)))) {
        return { state: current, applied: false, reason: "invalid_family" };
      }
      addBond(event.firstNpcId, event.secondNpcId, "partner");
      addBond(event.secondNpcId, event.firstNpcId, "partner");
      break;
    }
    case "partnership_ended": {
      const pair = bonds.filter((bond) => bond.kind === "partner" && bond.status === "active" &&
        ((bond.fromNpcId === event.firstNpcId && bond.toNpcId === event.secondNpcId) ||
         (bond.fromNpcId === event.secondNpcId && bond.toNpcId === event.firstNpcId)));
      if (pair.length !== 2) return { state: current, applied: false, reason: "invalid_family" };
      for (const bond of pair) {
        bond.status = "ended";
        bond.endedAtWorldTick = event.worldTick;
        bond.evidenceEventIds.push(event.id);
      }
      break;
    }
    case "death": {
      for (const bond of bonds) {
        if (bond.status === "active" && (bond.fromNpcId === event.npcId || bond.toNpcId === event.npcId)) {
          bond.status = "archived";
          bond.endedAtWorldTick = event.worldTick;
          bond.evidenceEventIds.push(event.id);
        }
      }
      break;
    }
    case "migration":
      // Migration deliberately preserves kinship; household/location changes are separate events.
      break;
  }

  return {
    applied: true,
    state: {
      bonds,
      appliedEventKeys: [...current.appliedEventKeys, event.idempotencyKey],
      deceasedNpcIds: event.type === "death" ? [...current.deceasedNpcIds, event.npcId] : [...current.deceasedNpcIds],
      lastWorldTick: event.worldTick,
    },
  };
}

function bondId(from: NpcId, to: NpcId, kind: FamilyBondKind): string {
  return `${kind}:${from}:${to}`;
}

/** True when following active parent/guardian edges from start can reach target. */
function hasAncestorPath(bonds: readonly FamilyBond[], start: NpcId, target: NpcId): boolean {
  const visited = new Set<NpcId>();
  const stack = [start];
  while (stack.length) {
    const current = stack.pop()!;
    if (current === target) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const bond of bonds) {
      if (bond.status === "active" && (bond.kind === "parent" || bond.kind === "guardian") && bond.fromNpcId === current) {
        stack.push(bond.toNpcId);
      }
    }
  }
  return false;
}

export function createEmptyFamilyLifecycleState(): FamilyLifecycleState {
  return { bonds: [], appliedEventKeys: [], deceasedNpcIds: [], lastWorldTick: 0 };
}
