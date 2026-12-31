import { describe, expect, it } from "vitest";
import {
  applyNpcSocialChange,
  createEmptyNpcSocialRelationshipState,
  type NpcSocialChange,
} from "./npcSocialRelationships";
import type { NpcEventId, NpcId } from "./npcPopulationContracts";

const a = "npc_a" as NpcId;
const b = "npc_b" as NpcId;
const base: NpcSocialChange = {
  eventId: "event_1" as NpcEventId,
  idempotencyKey: "social:event_1",
  fromNpcId: a,
  toNpcId: b,
  relationshipType: "friend",
  worldTick: 10,
  metricDeltas: { trust: 0.1, affection: 0.05 },
  evidence: "kept_promise",
};

describe("NOVARA directional NPC social relationships", () => {
  it("creates an evidence-backed directional relationship", () => {
    const result = applyNpcSocialChange(createEmptyNpcSocialRelationshipState(), base);
    expect(result.applied).toBe(true);
    expect(result.state.relationships).toHaveLength(1);
    expect(result.state.relationships[0]?.trust).toBeCloseTo(0.6);
    expect(result.state.relationships[0]?.evidenceEventIds).toEqual([base.eventId]);
  });

  it("does not assume feelings are reciprocal", () => {
    const first = applyNpcSocialChange(createEmptyNpcSocialRelationshipState(), base);
    const reverse = applyNpcSocialChange(first.state, {
      ...base,
      eventId: "event_2" as NpcEventId,
      idempotencyKey: "social:event_2",
      fromNpcId: b,
      toNpcId: a,
      metricDeltas: { trust: -0.1, fear: 0.1 },
      evidence: "harm",
      worldTick: 11,
    });
    expect(reverse.state.relationships).toHaveLength(2);
    expect(reverse.state.relationships.find((r) => r.fromNpcId === a)?.trust).toBeCloseTo(0.6);
    expect(reverse.state.relationships.find((r) => r.fromNpcId === b)?.trust).toBeCloseTo(0.4);
  });

  it("is idempotent and caps relationship metrics", () => {
    const state = createEmptyNpcSocialRelationshipState();
    const first = applyNpcSocialChange(state, { ...base, metricDeltas: { trust: 0.2 } });
    const duplicate = applyNpcSocialChange(first.state, { ...base, eventId: "retry" as NpcEventId });
    const capped = applyNpcSocialChange(first.state, {
      ...base, eventId: "event_3" as NpcEventId, idempotencyKey: "social:event_3",
      worldTick: 11, metricDeltas: { trust: 0.2 },
    });
    expect(duplicate.reason).toBe("duplicate");
    expect(capped.state.relationships[0]?.trust).toBe(0.9);
  });

  it("rejects self-links, oversized deltas and backwards timestamps", () => {
    const state = createEmptyNpcSocialRelationshipState();
    expect(applyNpcSocialChange(state, { ...base, toNpcId: a }).reason).toBe("self_relationship");
    expect(applyNpcSocialChange(state, { ...base, metricDeltas: { trust: 0.21 } }).reason).toBe("invalid_delta");
    const first = applyNpcSocialChange(state, base);
    expect(applyNpcSocialChange(first.state, {
      ...base, eventId: "old" as NpcEventId, idempotencyKey: "old", worldTick: 9,
    }).reason).toBe("invalid_event");
  });

  it("bounds evidence history and never changes economic state", () => {
    const first = applyNpcSocialChange(createEmptyNpcSocialRelationshipState(), base, {
      maxDeltaPerMetricPerEvent: 0.2, maxDebt: 50, maxEvidenceEvents: 1,
    });
    const second = applyNpcSocialChange(first.state, {
      ...base, eventId: "event_4" as NpcEventId, idempotencyKey: "social:event_4",
      worldTick: 11, metricDeltas: { debt: 0.2 },
    }, { maxDeltaPerMetricPerEvent: 0.2, maxDebt: 0.1, maxEvidenceEvents: 1 });
    expect(second.state.relationships[0]?.debt).toBe(0.1);
    expect(second.state.relationships[0]?.evidenceEventIds).toEqual(["event_4"]);
  });
});
