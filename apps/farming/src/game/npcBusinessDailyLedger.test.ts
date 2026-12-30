import { describe, expect, it } from "vitest";
import { createNpcBusinessDayClose, validateNpcBusinessLedgerEntry } from "./npcBusinessDailyLedger";

const sale = { id: "sale-1", businessId: "bakery-1", kind: "customer_sale" as const, amountNovara: 120, worldTick: 10, referenceId: "order-1", status: "posted" as const };
const rent = { id: "rent-1", businessId: "bakery-1", kind: "rent" as const, amountNovara: 25, worldTick: 11, referenceId: "lease-1", status: "posted" as const };

describe("NPC business daily ledger", () => {
  it("validates business-scoped ledger evidence", () => {
    expect(validateNpcBusinessLedgerEntry(sale, "bakery-1", 12).accepted).toBe(true);
    expect(validateNpcBusinessLedgerEntry(sale, "other", 12)).toEqual({ accepted: false, reason: "wrong_business" });
  });
  it("builds a read-only day close from posted entries", () => {
    const result = createNpcBusinessDayClose({ closeId: "close-1", businessId: "bakery-1", dayIndex: 3,
      openingTreasuryNovara: 50, snapshotVersion: 4, expectedSnapshotVersion: 4,
      createdAtWorldTick: 12, entries: [sale, rent] });
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.value.revenueNovara).toBe(120);
      expect(result.value.operatingCostsNovara).toBe(25);
      expect(result.value.closingTreasuryNovara).toBe(145);
      expect(result.value.status).toBe("proposed");
    }
  });
  it("rejects stale snapshots, duplicate events and insolvent closes", () => {
    expect(createNpcBusinessDayClose({ closeId: "c", businessId: "bakery-1", dayIndex: 1,
      openingTreasuryNovara: 0, snapshotVersion: 2, expectedSnapshotVersion: 1,
      createdAtWorldTick: 12, entries: [sale] })).toEqual({ accepted: false, reason: "stale_snapshot" });
    expect(createNpcBusinessDayClose({ closeId: "c", businessId: "bakery-1", dayIndex: 1,
      openingTreasuryNovara: 0, snapshotVersion: 1, expectedSnapshotVersion: 1,
      createdAtWorldTick: 12, entries: [sale, sale] })).toEqual({ accepted: false, reason: "duplicate_entry" });
    expect(createNpcBusinessDayClose({ closeId: "c", businessId: "bakery-1", dayIndex: 1,
      openingTreasuryNovara: 0, snapshotVersion: 1, expectedSnapshotVersion: 1,
      createdAtWorldTick: 12, entries: [{ ...rent, amountNovara: 500 }] })).toEqual({ accepted: false, reason: "invalid_balance" });
  });
  it("does not count voided or future events", () => {
    const result = createNpcBusinessDayClose({ closeId: "c", businessId: "bakery-1", dayIndex: 1,
      openingTreasuryNovara: 10, snapshotVersion: 1, expectedSnapshotVersion: 1,
      createdAtWorldTick: 12, entries: [{ ...sale, status: "voided" }, { ...rent, worldTick: 20 }] });
    expect(result).toEqual({ accepted: false, reason: "empty_period" });
  });
});
