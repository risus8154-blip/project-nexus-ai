import type { NpcEventId, NpcId, NpcLifeEvent, NpcLifeEvent as LifeEvent } from "./npcPopulationContracts";

export type DynamicNpcLifeEventType =
  | "job_lost"
  | "employment_changed"
  | "marriage"
  | "family_dispute"
  | "friendship_formed"
  | "migration"
  | "business_opened"
  | "business_closed";

export interface NpcLifeEventProposal {
  id: NpcEventId;
  idempotencyKey: string;
  type: DynamicNpcLifeEventType;
  subjectNpcId: NpcId;
  relatedNpcIds: NpcId[];
  worldTick: number;
  regionId: string;
  source: LifeEvent["source"];
  /** Evidence must come from an authoritative simulation, quest, contract or world system. */
  evidenceVerified: boolean;
  /** Required for events that change a personal relationship or voluntary life choice. */
  mutualConsent?: boolean;
  /** Age in completed world-years for every participant, supplied by the authoritative age service. */
  ageYearsByNpcId: Readonly<Record<string, number>>;
  payload: Record<string, string | number | boolean | null>;
}

export type NpcLifeEventProposalResult =
  | { accepted: true; event: NpcLifeEvent }
  | { accepted: false; reason: "invalid_identity" | "invalid_tick" | "missing_evidence" | "missing_consent" | "underage" | "missing_details" | "invalid_participants" };

const ADULT_EVENT_TYPES = new Set<DynamicNpcLifeEventType>(["marriage", "business_opened", "business_closed"]);
const CONSENT_EVENT_TYPES = new Set<DynamicNpcLifeEventType>(["marriage", "friendship_formed", "migration"]);

/**
 * Converts a fully evidenced simulation proposal into an append-only life event.
 * It never changes employment, relationships, location, businesses, inventory or currency.
 */
export function validateNpcLifeEventProposal(proposal: NpcLifeEventProposal): NpcLifeEventProposalResult {
  if (!proposal.id || !proposal.idempotencyKey || !proposal.subjectNpcId ||
      !proposal.regionId || !Array.isArray(proposal.relatedNpcIds) ||
      proposal.relatedNpcIds.includes(proposal.subjectNpcId) ||
      new Set(proposal.relatedNpcIds).size !== proposal.relatedNpcIds.length) {
    return { accepted: false, reason: "invalid_identity" };
  }
  if (!Number.isSafeInteger(proposal.worldTick) || proposal.worldTick < 0) {
    return { accepted: false, reason: "invalid_tick" };
  }
  if (!proposal.evidenceVerified) return { accepted: false, reason: "missing_evidence" };
  if (CONSENT_EVENT_TYPES.has(proposal.type) && proposal.mutualConsent !== true) {
    return { accepted: false, reason: "missing_consent" };
  }
  if (ADULT_EVENT_TYPES.has(proposal.type)) {
    const participants = [proposal.subjectNpcId, ...proposal.relatedNpcIds];
    if (participants.some((id) => !Number.isFinite(proposal.ageYearsByNpcId[id]) || proposal.ageYearsByNpcId[id]! < 18)) {
      return { accepted: false, reason: "underage" };
    }
  }

  const required: Record<DynamicNpcLifeEventType, string[]> = {
    job_lost: ["employmentId", "reasonCode"],
    employment_changed: ["employmentId", "employerId", "occupationId"],
    marriage: ["relationshipId", "ceremonyId"],
    family_dispute: ["disputeId", "reasonCode"],
    friendship_formed: ["relationshipId"],
    migration: ["destinationSettlementId", "travelEventId"],
    business_opened: ["businessId", "businessTypeId"],
    business_closed: ["businessId", "closureReason"],
  };
  if (required[proposal.type].some((key) => {
    const value = proposal.payload[key];
    return typeof value !== "string" || value.length === 0;
  })) return { accepted: false, reason: "missing_details" };

  if ((proposal.type === "marriage" || proposal.type === "friendship_formed" ||
      proposal.type === "family_dispute") && proposal.relatedNpcIds.length !== 1) {
    return { accepted: false, reason: "invalid_participants" };
  }
  if (proposal.type === "migration" && proposal.relatedNpcIds.length > 0) {
    return { accepted: false, reason: "invalid_participants" };
  }

  return {
    accepted: true,
    event: {
      id: proposal.id,
      idempotencyKey: proposal.idempotencyKey,
      type: proposal.type,
      subjectNpcId: proposal.subjectNpcId,
      relatedNpcIds: [...proposal.relatedNpcIds],
      worldTick: proposal.worldTick,
      regionId: proposal.regionId,
      source: proposal.source,
      payload: { ...proposal.payload, evidenceVerified: true },
      schemaVersion: 1,
    },
  };
}

/** A typed helper for consumers that need the canonical event vocabulary. */
export function isDynamicNpcLifeEvent(event: NpcLifeEvent): event is NpcLifeEvent & { type: DynamicNpcLifeEventType } {
  return ["job_lost", "employment_changed", "marriage", "family_dispute", "friendship_formed",
    "migration", "business_opened", "business_closed"].includes(event.type);
}
