import type { NpcEventId, NpcId, NpcRelationship, NpcRelationshipType } from "./npcPopulationContracts";

export type NpcSocialMetric = "trust" | "respect" | "affection" | "fear" | "debt";

export interface NpcSocialChange {
  eventId: NpcEventId;
  idempotencyKey: string;
  fromNpcId: NpcId;
  toNpcId: NpcId;
  relationshipType: NpcRelationshipType;
  worldTick: number;
  metricDeltas: Partial<Record<NpcSocialMetric, number>>;
  evidence: "conversation" | "kept_promise" | "broken_promise" | "help" | "harm" | "fair_trade" | "unfair_trade" | "shared_event" | "authored_story";
}

export interface NpcSocialRelationshipState {
  relationships: NpcRelationship[];
  appliedIdempotencyKeys: string[];
  version: number;
}

export interface NpcSocialPolicy {
  maxDeltaPerMetricPerEvent: number;
  maxDebt: number;
  maxEvidenceEvents: number;
}

export const DEFAULT_NPC_SOCIAL_POLICY: NpcSocialPolicy = {
  maxDeltaPerMetricPerEvent: 0.2,
  maxDebt: 1_000_000,
  maxEvidenceEvents: 64,
};

export type NpcSocialApplyReason = "duplicate" | "invalid_event" | "self_relationship" | "invalid_delta";

export interface NpcSocialApplyResult {
  state: NpcSocialRelationshipState;
  applied: boolean;
  reason?: NpcSocialApplyReason;
}

const METRICS = ["trust", "respect", "affection", "fear", "debt"] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Applies one evidence-backed, directional relationship update.
 * It changes social state only; it never grants items, currency, quests or permissions.
 */
export function applyNpcSocialChange(
  current: NpcSocialRelationshipState,
  change: NpcSocialChange,
  policy: NpcSocialPolicy = DEFAULT_NPC_SOCIAL_POLICY,
): NpcSocialApplyResult {
  if (current.appliedIdempotencyKeys.includes(change.idempotencyKey)) {
    return { state: current, applied: false, reason: "duplicate" };
  }
  if (!change.eventId || !change.idempotencyKey || !change.fromNpcId || !change.toNpcId ||
      !Number.isSafeInteger(change.worldTick) || change.worldTick < 0 ||
      !Number.isFinite(policy.maxDeltaPerMetricPerEvent) || policy.maxDeltaPerMetricPerEvent < 0 ||
      !Number.isFinite(policy.maxDebt) || policy.maxDebt < 0 ||
      !Number.isSafeInteger(policy.maxEvidenceEvents) || policy.maxEvidenceEvents < 1) {
    return { state: current, applied: false, reason: "invalid_event" };
  }
  if (change.fromNpcId === change.toNpcId) {
    return { state: current, applied: false, reason: "self_relationship" };
  }
  for (const [metric, delta] of Object.entries(change.metricDeltas)) {
    if (!METRICS.includes(metric as NpcSocialMetric) || typeof delta !== "number" ||
        !Number.isFinite(delta) || Math.abs(delta) > policy.maxDeltaPerMetricPerEvent) {
      return { state: current, applied: false, reason: "invalid_delta" };
    }
  }

  const relationships = current.relationships.map((relationship) => ({
    ...relationship,
    evidenceEventIds: [...relationship.evidenceEventIds],
  }));
  const index = relationships.findIndex((relationship) =>
    relationship.fromNpcId === change.fromNpcId && relationship.toNpcId === change.toNpcId,
  );
  const existing = index >= 0 ? relationships[index]! : undefined;
  const relationship: NpcRelationship = existing ?? {
    id: `social:${change.fromNpcId}:${change.toNpcId}`,
    fromNpcId: change.fromNpcId,
    toNpcId: change.toNpcId,
    type: change.relationshipType,
    trust: 0.5,
    respect: 0.5,
    affection: 0.5,
    fear: 0,
    debt: 0,
    status: "active",
    evidenceEventIds: [],
    updatedAtWorldTick: change.worldTick,
  };

  if (change.worldTick < relationship.updatedAtWorldTick) {
    return { state: current, applied: false, reason: "invalid_event" };
  }

  relationship.type = change.relationshipType;
  for (const metric of METRICS) {
    const delta = change.metricDeltas[metric] ?? 0;
    const max = metric === "debt" ? policy.maxDebt : 1;
    relationship[metric] = clamp(relationship[metric] + delta, 0, max);
  }
  relationship.updatedAtWorldTick = change.worldTick;
  relationship.evidenceEventIds = [...relationship.evidenceEventIds, change.eventId]
    .slice(-policy.maxEvidenceEvents);
  relationship.status = relationship.trust < 0.2 || relationship.fear > 0.8
    ? "strained"
    : relationship.status === "archived" || relationship.status === "severed" ? relationship.status : "active";

  if (index >= 0) relationships[index] = relationship;
  else relationships.push(relationship);

  return {
    applied: true,
    state: {
      relationships,
      appliedIdempotencyKeys: [...current.appliedIdempotencyKeys, change.idempotencyKey],
      version: current.version + 1,
    },
  };
}

export function createEmptyNpcSocialRelationshipState(): NpcSocialRelationshipState {
  return { relationships: [], appliedIdempotencyKeys: [], version: 0 };
}
