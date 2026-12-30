import type { NpcEventId, NpcId, NpcLifeEvent } from "./npcPopulationContracts";
import { appendNpcLifeEvent, type NpcLifeHistoryState } from "./npcLifeHistory";
import { applyFamilyLifecycleEvent, type FamilyLifecycleState, type FamilyNpcFacts } from "./npcFamilyLifecycle";
import { applyNpcSocialChange, type NpcSocialRelationshipState } from "./npcSocialRelationships";
import { validateNpcLifeEventProposal, type NpcLifeEventProposal } from "./npcLifeEventEngine";

export interface NpcLifeEventAggregateSnapshot {
  aggregateVersions: Readonly<Record<string, number>>;
  lifeHistoryByNpcId: Readonly<Record<string, NpcLifeHistoryState>>;
  family: FamilyLifecycleState;
  social: NpcSocialRelationshipState;
  familyFacts: FamilyNpcFacts;
}
export interface NpcLifeEventAggregateWriteSet {
  event: NpcLifeEvent;
  expectedAggregateVersions: Record<string, number>;
  lifeHistoryByNpcId: Record<string, NpcLifeHistoryState>;
  family: FamilyLifecycleState;
  social: NpcSocialRelationshipState;
  domainEvents: Array<{
    aggregateType: "employment" | "business" | "settlement";
    aggregateId: string;
    eventType: "job_lost" | "employment_changed" | "business_opened" | "business_closed" | "migration";
    eventId: NpcEventId;
    worldTick: number;
    payload: Record<string, string | number | boolean | null>;
  }>;
}
export type NpcLifeEventPlanResult =
  | { accepted: true; writeSet: NpcLifeEventAggregateWriteSet }
  | { accepted: false; reason: "invalid_proposal" | "missing_snapshot" | "duplicate" | "family_rejected" | "social_rejected" | "missing_aggregate_version" };

function domainTarget(event: NpcLifeEvent): NpcLifeEventAggregateWriteSet["domainEvents"][number] | undefined {
  if (event.type === "job_lost" || event.type === "employment_changed") {
    const id = event.payload.employmentId;
    if (typeof id !== "string" || !id) return undefined;
    return { aggregateType: "employment", aggregateId: id, eventType: event.type, eventId: event.id, worldTick: event.worldTick, payload: event.payload };
  }
  if (event.type === "business_opened" || event.type === "business_closed") {
    const id = event.payload.businessId;
    if (typeof id !== "string" || !id) return undefined;
    return { aggregateType: "business", aggregateId: id, eventType: event.type, eventId: event.id, worldTick: event.worldTick, payload: event.payload };
  }
  if (event.type === "migration") {
    const id = event.payload.destinationSettlementId;
    if (typeof id !== "string" || !id) return undefined;
    return { aggregateType: "settlement", aggregateId: String(event.subjectNpcId), eventType: "migration", eventId: event.id, worldTick: event.worldTick, payload: event.payload };
  }
  return undefined;
}

/** Pure planner: no persistence. All snapshots must come from an authenticated server read. */
export function planNpcLifeEventAtomicWrite(proposal: NpcLifeEventProposal, snapshot: NpcLifeEventAggregateSnapshot): NpcLifeEventPlanResult {
  const validated = validateNpcLifeEventProposal(proposal);
  if (!validated.accepted) return { accepted: false, reason: "invalid_proposal" };
  const event = validated.event;
  const participants = [event.subjectNpcId, ...event.relatedNpcIds];
  if (participants.some((id) => !snapshot.lifeHistoryByNpcId[String(id)])) return { accepted: false, reason: "missing_snapshot" };
  if (participants.some((id) => snapshot.lifeHistoryByNpcId[String(id)]!.processedIdempotencyKeys.includes(event.idempotencyKey))) {
    return { accepted: false, reason: "duplicate" };
  }

  const expectedAggregateVersions: Record<string, number> = {};
  const requiredKeys = ["npc:" + event.subjectNpcId, ...event.relatedNpcIds.map((id) => "npc:" + id), "npc-family", "npc-social"];
  for (const key of requiredKeys) {
    const version = snapshot.aggregateVersions[key];
    if (!Number.isSafeInteger(version) || version < 0) return { accepted: false, reason: "missing_aggregate_version" };
    expectedAggregateVersions[key] = version;
  }

  let family = snapshot.family;
  if (event.type === "marriage") {
    const result = applyFamilyLifecycleEvent(family, {
      id: event.id, idempotencyKey: event.idempotencyKey, type: "partnership_started",
      firstNpcId: event.subjectNpcId, secondNpcId: event.relatedNpcIds[0]!, worldTick: event.worldTick,
    }, snapshot.familyFacts);
    if (!result.applied) return { accepted: false, reason: "family_rejected" };
    family = result.state;
  }

  let social = snapshot.social;
  const pairs = event.type === "marriage" || event.type === "friendship_formed"
    ? [
        { fromNpcId: event.subjectNpcId, toNpcId: event.relatedNpcIds[0]!, relationshipType: event.type === "marriage" ? "partner" as const : "friend" as const },
        { fromNpcId: event.relatedNpcIds[0]!, toNpcId: event.subjectNpcId, relationshipType: event.type === "marriage" ? "partner" as const : "friend" as const },
      ]
    : event.type === "family_dispute"
      ? [{ fromNpcId: event.subjectNpcId, toNpcId: event.relatedNpcIds[0]!, relationshipType: "rival" as const }]
      : [];
  for (let i = 0; i < pairs.length; i += 1) {
    const pair = pairs[i]!;
    const result = applyNpcSocialChange(social, {
      eventId: event.id, idempotencyKey: event.idempotencyKey + ":social:" + i,
      fromNpcId: pair.fromNpcId, toNpcId: pair.toNpcId, relationshipType: pair.relationshipType,
      worldTick: event.worldTick,
      metricDeltas: event.type === "family_dispute" ? { trust: -0.05, affection: -0.05 } : {},
      evidence: event.type === "family_dispute" ? "shared_event" : "authored_story",
    });
    if (!result.applied) return { accepted: false, reason: "social_rejected" };
    social = result.state;
  }

  const lifeHistoryByNpcId: Record<string, NpcLifeHistoryState> = {};
  for (const participant of participants) {
    const participantEvent: NpcLifeEvent = {
      ...event,
      subjectNpcId: participant,
      actorNpcId: participant === event.subjectNpcId ? undefined : event.subjectNpcId,
      relatedNpcIds: participants.filter((id) => id !== participant),
      payload: { ...event.payload, emotionalWeight: event.type === "family_dispute" ? 0.85 : 0.75 },
    };
    const result = appendNpcLifeEvent(snapshot.lifeHistoryByNpcId[String(participant)]!, participantEvent);
    if (result.duplicate) return { accepted: false, reason: "duplicate" };
    lifeHistoryByNpcId[String(participant)] = result.state;
  }

  const domainEvents = [domainTarget(event)].filter((item): item is NonNullable<typeof item> => item !== undefined);
  for (const item of domainEvents) {
    const key = item.aggregateType + ":" + item.aggregateId;
    const version = snapshot.aggregateVersions[key];
    if (!Number.isSafeInteger(version) || version < 0) return { accepted: false, reason: "missing_aggregate_version" };
    expectedAggregateVersions[key] = version;
  }
  return { accepted: true, writeSet: { event, expectedAggregateVersions, lifeHistoryByNpcId, family, social, domainEvents } };
}

export interface NpcLifeEventAtomicTransaction {
  /** Adapter must atomically compare versions, enforce unique event keys and persist the full write set. */
  commit(writeSet: NpcLifeEventAggregateWriteSet): Promise<"committed" | "conflict" | "duplicate">;
}
export type NpcLifeEventCommitResult =
  | { committed: true }
  | { committed: false; reason: "invalid_proposal" | "missing_snapshot" | "duplicate" | "family_rejected" | "social_rejected" | "missing_aggregate_version" | "version_conflict" | "duplicate_commit" };

export async function commitNpcLifeEventAtomically(
  proposal: NpcLifeEventProposal,
  snapshot: NpcLifeEventAggregateSnapshot,
  transaction: NpcLifeEventAtomicTransaction,
): Promise<NpcLifeEventCommitResult> {
  const plan = planNpcLifeEventAtomicWrite(proposal, snapshot);
  if (!plan.accepted) return { committed: false, reason: plan.reason };
  const result = await transaction.commit(plan.writeSet);
  if (result === "conflict") return { committed: false, reason: "version_conflict" };
  if (result === "duplicate") return { committed: false, reason: "duplicate_commit" };
  return { committed: true };
}
