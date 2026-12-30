import { describe, expect, it } from "vitest";
import { validateNpcLifeEventProposal, type NpcLifeEventProposal } from "./npcLifeEventEngine";
import type { NpcId } from "./npcPopulationContracts";

const mira = "npc_mira" as NpcId;
const tovan = "npc_tovan" as NpcId;

function proposal(overrides: Partial<NpcLifeEventProposal> = {}): NpcLifeEventProposal {
  return {
    id: "life-event-1" as NpcLifeEventProposal["id"],
    idempotencyKey: "sim:life-event-1",
    type: "marriage",
    subjectNpcId: mira,
    relatedNpcIds: [tovan],
    worldTick: 500,
    regionId: "haven_isles",
    source: "simulation",
    evidenceVerified: true,
    mutualConsent: true,
    ageYearsByNpcId: { [mira]: 26, [tovan]: 28 },
    payload: { relationshipId: "relationship-1", ceremonyId: "ceremony-1" },
    ...overrides,
  };
}

describe("NOVARA dynamic NPC life event validation", () => {
  it("accepts an evidenced, consensual adult marriage as an append-only event", () => {
    const result = validateNpcLifeEventProposal(proposal());
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.event.type).toBe("marriage");
      expect(result.event.relatedNpcIds).toEqual([tovan]);
      expect(result.event.payload.evidenceVerified).toBe(true);
    }
  });

  it("rejects marriage without mutual consent or adult participants", () => {
    expect(validateNpcLifeEventProposal(proposal({ mutualConsent: false }))).toMatchObject({
      accepted: false, reason: "missing_consent",
    });
    expect(validateNpcLifeEventProposal(proposal({ ageYearsByNpcId: { [mira]: 17, [tovan]: 28 } }))).toMatchObject({
      accepted: false, reason: "underage",
    });
  });

  it("requires authoritative evidence before recording a major life change", () => {
    expect(validateNpcLifeEventProposal(proposal({ evidenceVerified: false }))).toMatchObject({
      accepted: false, reason: "missing_evidence",
    });
  });

  it("validates employment loss and new employment details", () => {
    const lost = validateNpcLifeEventProposal(proposal({
      type: "job_lost", relatedNpcIds: [], mutualConsent: undefined,
      payload: { employmentId: "employment-9", reasonCode: "business_closed" },
    }));
    const hired = validateNpcLifeEventProposal(proposal({
      type: "employment_changed", relatedNpcIds: [], mutualConsent: undefined,
      payload: { employmentId: "employment-10", employerId: "shop-2", occupationId: "baker" },
    }));
    expect(lost.accepted).toBe(true);
    expect(hired.accepted).toBe(true);
  });

  it("requires consent for friendship and migration, and destination evidence for migration", () => {
    expect(validateNpcLifeEventProposal(proposal({
      type: "friendship_formed", payload: { relationshipId: "friend-1" }, mutualConsent: false,
    })).accepted).toBe(false);
    expect(validateNpcLifeEventProposal(proposal({
      type: "migration", relatedNpcIds: [], payload: { destinationSettlementId: "east-haven", travelEventId: "travel-1" },
    })).accepted).toBe(true);
  });

  it("rejects malformed family, dispute and business event details", () => {
    expect(validateNpcLifeEventProposal(proposal({
      type: "family_dispute", payload: { disputeId: "dispute-1" },
    }))).toMatchObject({ accepted: false, reason: "missing_details" });
    expect(validateNpcLifeEventProposal(proposal({
      type: "business_opened", relatedNpcIds: [], payload: { businessId: "shop-1", businessTypeId: "bakery" },
    })).accepted).toBe(true);
    expect(validateNpcLifeEventProposal(proposal({
      type: "business_closed", relatedNpcIds: [], payload: { businessId: "shop-1", closureReason: "insolvency" },
    })).accepted).toBe(true);
  });

  it("rejects invalid timestamps and duplicate participants", () => {
    expect(validateNpcLifeEventProposal(proposal({ worldTick: -1 }))).toMatchObject({ accepted: false, reason: "invalid_tick" });
    expect(validateNpcLifeEventProposal(proposal({ relatedNpcIds: [tovan, tovan] })).reason).toBe("invalid_identity");
  });
});
