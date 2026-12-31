import type {
  GeneratedNpcRecord,
} from "./npcPopulationGenerator";
import type {
  NpcHousehold,
  NpcRelationship,
  NpcRelationshipType,
} from "./npcPopulationContracts";

export interface NpcHouseholdGraph {
  households: NpcHousehold[];
  relationships: NpcRelationship[];
}

/**
 * Builds a deterministic household graph from a bounded batch of generated
 * records. This is an offline content step; persistence remains server-owned.
 */
export function buildNpcHouseholdGraph(records: readonly GeneratedNpcRecord[]): NpcHouseholdGraph {
  const groups = new Map<string, GeneratedNpcRecord[]>();
  for (const record of records) {
    const current = groups.get(record.householdKey) ?? [];
    current.push(record);
    groups.set(record.householdKey, current);
  }

  const households: NpcHousehold[] = [];
  const relationships: NpcRelationship[] = [];

  for (const [householdKey, members] of groups) {
    const ordered = [...members].sort((a, b) => a.identity.id.localeCompare(b.identity.id));
    const settlementId = ordered[0]!.identity.currentSettlementId;
    const memberNpcIds = ordered.map((member) => member.identity.id);
    const householdRoleByNpcId: Record<string, string> = {};

    for (const member of ordered) {
      const stage = member.identity.lifeStage;
      householdRoleByNpcId[member.identity.id] =
        stage === "infant" || stage === "child" ? "young_dependent" :
        stage === "teen" ? "young_member" :
        stage === "elder" ? "elder_member" : "adult_member";
    }

    households.push({
      id: householdKey as NpcHousehold["id"],
      settlementId,
      homeLocationId: `${settlementId}:household:${householdKey}`,
      memberNpcIds,
      householdRoleByNpcId,
      sharedHistoryEventIds: [],
      version: 1,
    });

    for (let left = 0; left < ordered.length; left += 1) {
      for (let right = left + 1; right < ordered.length; right += 1) {
        const a = ordered[left]!;
        const b = ordered[right]!;
        const type = inferKinship(a.identity.lifeStage, b.identity.lifeStage);
        if (!type) continue;
        const relationshipId = `${householdKey}:${a.identity.id}:${b.identity.id}`;
        relationships.push(makeRelationship(relationshipId, a.identity.id, b.identity.id, type, 0));
        relationships.push(makeRelationship(`${relationshipId}:reverse`, b.identity.id, a.identity.id, reverseKinship(type), 0));
      }
    }
  }

  return { households, relationships };
}

function inferKinship(
  a: GeneratedNpcRecord["identity"]["lifeStage"],
  b: GeneratedNpcRecord["identity"]["lifeStage"],
): NpcRelationshipType | null {
  const young = new Set(["infant", "child", "teen"]);
  if ((a === "adult" || a === "elder") && young.has(b)) return a === "adult" ? "parent" : "guardian";
  if (young.has(a) && (b === "adult" || b === "elder")) return b === "adult" ? "child" : "dependant";
  if (a === "elder" && b === "adult") return "parent";
  if (a === "adult" && b === "elder") return "child";
  if (a === b) return "sibling";
  return null;
}

function reverseKinship(type: NpcRelationshipType): NpcRelationshipType {
  switch (type) {
    case "parent": return "child";
    case "child": return "parent";
    case "guardian": return "dependant";
    case "dependant": return "guardian";
    default: return type;
  }
}

function makeRelationship(
  id: string,
  fromNpcId: NpcRelationship["fromNpcId"],
  toNpcId: NpcRelationship["toNpcId"],
  type: NpcRelationshipType,
  worldTick: number,
): NpcRelationship {
  return {
    id, fromNpcId, toNpcId, type,
    trust: 0.5, respect: 0.5, affection: 0.5, fear: 0, debt: 0,
    status: "active", evidenceEventIds: [], updatedAtWorldTick: worldTick,
  };
}
