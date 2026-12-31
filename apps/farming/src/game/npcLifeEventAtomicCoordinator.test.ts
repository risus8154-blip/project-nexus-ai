import { describe, expect, it, vi } from "vitest";
import { commitNpcLifeEventAtomically, planNpcLifeEventAtomicWrite, type NpcLifeEventAggregateSnapshot, type NpcLifeEventProposal } from "./npcLifeEventAtomicCoordinator";
import { createEmptyFamilyLifecycleState } from "./npcFamilyLifecycle";
import { createEmptyNpcSocialRelationshipState } from "./npcSocialRelationships";
import type { NpcId, NpcLifeStage } from "./npcPopulationContracts";
import type { NpcLifeHistoryState } from "./npcLifeHistory";

const a = "npc_mira" as NpcId;
const b = "npc_tovan" as NpcId;
const empty: NpcLifeHistoryState = { events: [], memories: [], processedIdempotencyKeys: [], version: 0 };
const snapshot: NpcLifeEventAggregateSnapshot = {
  aggregateVersions: { "npc:npc_mira": 1, "npc:npc_tovan": 1, "npc-family": 3, "npc-social": 5 },
  lifeHistoryByNpcId: { [a]: empty, [b]: empty },
  family: createEmptyFamilyLifecycleState(), social: createEmptyNpcSocialRelationshipState(),
  familyFacts: { lifeStageByNpcId: new Map<NpcId, NpcLifeStage>([[a, "adult"], [b, "adult"]]) },
};
function proposal(overrides: Partial<NpcLifeEventProposal> = {}): NpcLifeEventProposal {
  return {
    id: "event-marriage" as NpcLifeEventProposal["id"], idempotencyKey: "world:marriage:1",
    type: "marriage", subjectNpcId: a, relatedNpcIds: [b], worldTick: 10, regionId: "haven",
    source: "simulation", evidenceVerified: true, mutualConsent: true,
    ageYearsByNpcId: { [a]: 26, [b]: 28 },
    payload: { relationshipId: "rel-1", ceremonyId: "ceremony-1" }, ...overrides,
  };
}
describe("NPC atomic life-event coordinator", () => {
  it("plans family, reciprocal relationships and private memories as one write set", () => {
    const result = planNpcLifeEventAtomicWrite(proposal(), snapshot);
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.writeSet.family.bonds).toHaveLength(2);
      expect(result.writeSet.social.relationships).toHaveLength(2);
      expect(Object.keys(result.writeSet.lifeHistoryByNpcId)).toEqual([a, b]);
      expect(result.writeSet.lifeHistoryByNpcId[a]?.memories).toHaveLength(1);
      expect(result.writeSet.lifeHistoryByNpcId[b]?.memories).toHaveLength(1);
      expect(result.writeSet.expectedAggregateVersions["npc-family"]).toBe(3);
    }
    expect(snapshot.family.bonds).toHaveLength(0);
    expect(snapshot.social.relationships).toHaveLength(0);
  });
  it("rejects absent aggregate versions before commit", () => {
    const stale = { ...snapshot, aggregateVersions: { ...snapshot.aggregateVersions, "npc-family": undefined } };
    expect(planNpcLifeEventAtomicWrite(proposal(), stale as unknown as NpcLifeEventAggregateSnapshot)).toMatchObject({ accepted: false, reason: "missing_aggregate_version" });
  });
  it("rejects if any participant has already processed the event", () => {
    const used = { ...empty, processedIdempotencyKeys: ["world:marriage:1"] };
    const duplicate = { ...snapshot, lifeHistoryByNpcId: { [a]: empty, [b]: used } };
    expect(planNpcLifeEventAtomicWrite(proposal(), duplicate)).toMatchObject({ accepted: false, reason: "duplicate" });
  });
  it("commits once and maps transaction conflicts", async () => {
    const commit = vi.fn().mockResolvedValue("committed");
    await expect(commitNpcLifeEventAtomically(proposal(), snapshot, { commit })).resolves.toEqual({ committed: true });
    expect(commit).toHaveBeenCalledTimes(1);
    const conflict = vi.fn().mockResolvedValue("conflict");
    await expect(commitNpcLifeEventAtomically(proposal(), snapshot, { commit: conflict })).resolves.toEqual({ committed: false, reason: "version_conflict" });
  });
  it("creates an employment outbox event without mutating the employment aggregate", () => {
    const jobSnapshot = { ...snapshot, aggregateVersions: { "npc:npc_mira": 1, "npc-family": 3, "npc-social": 5, "employment:employment-4": 2 }, lifeHistoryByNpcId: { [a]: empty } };
    const result = planNpcLifeEventAtomicWrite(proposal({ type: "job_lost", relatedNpcIds: [], mutualConsent: undefined, payload: { employmentId: "employment-4", reasonCode: "business_closed" } }), jobSnapshot);
    expect(result.accepted).toBe(true);
    if (result.accepted) expect(result.writeSet.domainEvents[0]?.aggregateId).toBe("employment-4");
  });
});
