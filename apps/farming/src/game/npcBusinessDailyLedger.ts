export type NpcBusinessLedgerKind = "customer_sale" | "supplier_purchase" | "payroll" | "rent" | "tax" | "maintenance";
export interface NpcBusinessLedgerEntry {
  id: string;
  businessId: string;
  kind: NpcBusinessLedgerKind;
  amountNovara: number;
  worldTick: number;
  referenceId: string;
  status: "posted" | "voided";
}
export interface NpcBusinessDayClose {
  id: string;
  businessId: string;
  dayIndex: number;
  openingTreasuryNovara: number;
  closingTreasuryNovara: number;
  revenueNovara: number;
  operatingCostsNovara: number;
  netOperatingResultNovara: number;
  includedEntryIds: string[];
  snapshotVersion: number;
  createdAtWorldTick: number;
  status: "proposed";
}
export type NpcBusinessLedgerResult<T> =
  | { accepted: true; value: T }
  | { accepted: false; reason: "invalid_identity" | "invalid_amount" | "invalid_time" | "wrong_business" | "stale_snapshot" | "duplicate_entry" | "invalid_balance" | "empty_period" | "invalid_day" };

/** Validates a ledger event. Posting remains an authoritative server operation. */
export function validateNpcBusinessLedgerEntry(
  entry: NpcBusinessLedgerEntry,
  businessId: string,
  worldTick: number,
): NpcBusinessLedgerResult<NpcBusinessLedgerEntry> {
  if (!entry.id || !entry.businessId || !entry.referenceId) return { accepted: false, reason: "invalid_identity" };
  if (entry.businessId !== businessId) return { accepted: false, reason: "wrong_business" };
  if (!Number.isSafeInteger(entry.amountNovara) || entry.amountNovara < 0) return { accepted: false, reason: "invalid_amount" };
  if (!Number.isSafeInteger(entry.worldTick) || !Number.isSafeInteger(worldTick) ||
      entry.worldTick > worldTick || entry.worldTick < 0) return { accepted: false, reason: "invalid_time" };
  return { accepted: true, value: { ...entry } };
}

/** Produces an auditable close proposal; it never changes treasury or posts ledger entries. */
export function createNpcBusinessDayClose(input: {
  closeId: string;
  businessId: string;
  dayIndex: number;
  openingTreasuryNovara: number;
  snapshotVersion: number;
  expectedSnapshotVersion: number;
  createdAtWorldTick: number;
  entries: NpcBusinessLedgerEntry[];
}): NpcBusinessLedgerResult<NpcBusinessDayClose> {
  if (!input.closeId.trim() || !input.businessId) return { accepted: false, reason: "invalid_identity" };
  if (!Number.isSafeInteger(input.dayIndex) || input.dayIndex < 0) return { accepted: false, reason: "invalid_day" };
  if (!Number.isSafeInteger(input.snapshotVersion) || input.snapshotVersion !== input.expectedSnapshotVersion) return { accepted: false, reason: "stale_snapshot" };
  if (!Number.isSafeInteger(input.openingTreasuryNovara) || input.openingTreasuryNovara < 0) return { accepted: false, reason: "invalid_balance" };
  if (!Number.isSafeInteger(input.createdAtWorldTick) || input.createdAtWorldTick < 0) return { accepted: false, reason: "invalid_time" };
  const period = input.entries.filter((e) => e.status === "posted" && e.worldTick <= input.createdAtWorldTick);
  if (period.length === 0) return { accepted: false, reason: "empty_period" };
  const ids = period.map((e) => e.id);
  if (new Set(ids).size !== ids.length) return { accepted: false, reason: "duplicate_entry" };
  if (period.some((e) => e.businessId !== input.businessId || !Number.isSafeInteger(e.amountNovara) || e.amountNovara < 0)) {
    return { accepted: false, reason: "invalid_amount" };
  }
  const revenue = period.filter((e) => e.kind === "customer_sale").reduce((n, e) => n + e.amountNovara, 0);
  const costs = period.filter((e) => e.kind !== "customer_sale").reduce((n, e) => n + e.amountNovara, 0);
  const closing = input.openingTreasuryNovara + revenue - costs;
  if (![revenue, costs, closing].every(Number.isSafeInteger) || closing < 0) return { accepted: false, reason: "invalid_balance" };
  return { accepted: true, value: {
    id: input.closeId, businessId: input.businessId, dayIndex: input.dayIndex,
    openingTreasuryNovara: input.openingTreasuryNovara, closingTreasuryNovara: closing,
    revenueNovara: revenue, operatingCostsNovara: costs, netOperatingResultNovara: revenue - costs,
    includedEntryIds: ids, snapshotVersion: input.snapshotVersion,
    createdAtWorldTick: input.createdAtWorldTick, status: "proposed",
  } };
}
