import type { NpcId } from "./npcPopulationContracts";

export interface NpcEmploymentContract {
  id: string;
  businessId: string;
  workerNpcId: NpcId;
  roleId: string;
  wageNovaraPerShift: number;
  shiftDurationWorldTicks: number;
  shiftsPerPayPeriod: number;
  startsAtWorldTick: number;
  endsAtWorldTick?: number;
  status: "offered" | "active" | "suspended" | "ended";
  version: number;
}
export interface NpcShiftRecord {
  id: string;
  contractId: string;
  workerNpcId: NpcId;
  startedAtWorldTick: number;
  scheduledEndWorldTick: number;
  completedAtWorldTick?: number;
  status: "scheduled" | "started" | "completed" | "missed" | "cancelled";
  version: number;
}
export interface NpcPayrollQuote {
  id: string;
  businessId: string;
  contractId: string;
  workerNpcId: NpcId;
  completedShiftIds: string[];
  grossNovara: number;
  createdAtWorldTick: number;
  expiresAtWorldTick: number;
  contractVersion: number;
  status: "quoted";
}
export type NpcOperationResult<T> =
  | { accepted: true; value: T }
  | { accepted: false; reason: "invalid_identity" | "invalid_terms" | "invalid_time" | "wrong_business" | "wrong_worker" | "inactive_contract" | "invalid_state" | "stale_version" | "invalid_shift" | "empty_pay_period" | "invalid_amount" };

/** Accepts a worker contract as domain state only; no payroll is issued. */
export function activateNpcEmployment(
  contract: NpcEmploymentContract,
  businessId: string,
  workerNpcId: NpcId,
  expectedVersion: number,
  worldTick: number,
): NpcOperationResult<NpcEmploymentContract> {
  if (!contract.id || !contract.businessId || !contract.workerNpcId) return { accepted: false, reason: "invalid_identity" };
  if (contract.businessId !== businessId) return { accepted: false, reason: "wrong_business" };
  if (contract.workerNpcId !== workerNpcId) return { accepted: false, reason: "wrong_worker" };
  if (contract.version !== expectedVersion) return { accepted: false, reason: "stale_version" };
  if (contract.status !== "offered") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(contract.wageNovaraPerShift) || contract.wageNovaraPerShift < 0 ||
      !Number.isSafeInteger(contract.shiftDurationWorldTicks) || contract.shiftDurationWorldTicks < 1 ||
      !Number.isSafeInteger(contract.shiftsPerPayPeriod) || contract.shiftsPerPayPeriod < 1) {
    return { accepted: false, reason: "invalid_terms" };
  }
  if (!Number.isSafeInteger(worldTick) || worldTick < contract.startsAtWorldTick ||
      (contract.endsAtWorldTick !== undefined && worldTick > contract.endsAtWorldTick)) {
    return { accepted: false, reason: "invalid_time" };
  }
  return { accepted: true, value: { ...contract, status: "active", version: contract.version + 1 } };
}

/** Shift completion is evidence for payroll review, not an automatic payment. */
export function completeNpcShift(
  shift: NpcShiftRecord,
  contract: NpcEmploymentContract,
  worldTick: number,
  expectedShiftVersion: number,
): NpcOperationResult<NpcShiftRecord> {
  if (shift.contractId !== contract.id || shift.workerNpcId !== contract.workerNpcId) return { accepted: false, reason: "invalid_identity" };
  if (shift.version !== expectedShiftVersion) return { accepted: false, reason: "stale_version" };
  if (contract.status !== "active") return { accepted: false, reason: "inactive_contract" };
  if (shift.status !== "started") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(worldTick) || worldTick < shift.scheduledEndWorldTick) return { accepted: false, reason: "invalid_time" };
  return { accepted: true, value: { ...shift, status: "completed", completedAtWorldTick: worldTick, version: shift.version + 1 } };
}

/** Creates a payroll quote from completed shifts only. It does not debit or credit NOVARA. */
export function createNpcPayrollQuote(
  contract: NpcEmploymentContract,
  shifts: NpcShiftRecord[],
  quoteId: string,
  worldTick: number,
  ttlWorldTicks = 5,
): NpcOperationResult<NpcPayrollQuote> {
  if (contract.status !== "active") return { accepted: false, reason: "inactive_contract" };
  if (!quoteId.trim() || !Number.isSafeInteger(worldTick) || !Number.isSafeInteger(ttlWorldTicks) || ttlWorldTicks < 1) {
    return { accepted: false, reason: "invalid_time" };
  }
  const completed = shifts.filter((shift) => shift.contractId === contract.id &&
    shift.workerNpcId === contract.workerNpcId && shift.status === "completed" && shift.completedAtWorldTick !== undefined &&
    shift.completedAtWorldTick <= worldTick);
  if (completed.length === 0) return { accepted: false, reason: "empty_pay_period" };
  const grossNovara = completed.length * contract.wageNovaraPerShift;
  if (!Number.isSafeInteger(grossNovara) || grossNovara < 0) return { accepted: false, reason: "invalid_amount" };
  return {
    accepted: true,
    value: {
      id: quoteId, businessId: contract.businessId, contractId: contract.id, workerNpcId: contract.workerNpcId,
      completedShiftIds: completed.map((shift) => shift.id), grossNovara,
      createdAtWorldTick: worldTick, expiresAtWorldTick: worldTick + ttlWorldTicks,
      contractVersion: contract.version, status: "quoted",
    },
  };
}

export interface NpcSupplierOrder {
  id: string;
  buyerBusinessId: string;
  supplierNpcId: NpcId;
  itemId: string;
  quantity: number;
  unitPriceNovara: number;
  totalNovara: number;
  createdAtWorldTick: number;
  expiresAtWorldTick: number;
  status: "proposed" | "accepted" | "delivered" | "cancelled" | "expired";
  version: number;
}

/** Validates a supplier proposal only; no payment, stock reservation or delivery occurs. */
export function validateNpcSupplierOrder(
  order: NpcSupplierOrder,
  expectedVersion: number,
  worldTick: number,
): NpcOperationResult<NpcSupplierOrder> {
  if (!order.id || !order.buyerBusinessId || !order.supplierNpcId || !order.itemId) return { accepted: false, reason: "invalid_identity" };
  if (order.version !== expectedVersion) return { accepted: false, reason: "stale_version" };
  if (order.status !== "proposed") return { accepted: false, reason: "invalid_state" };
  if (!Number.isSafeInteger(order.quantity) || order.quantity < 1 ||
      !Number.isSafeInteger(order.unitPriceNovara) || order.unitPriceNovara < 0 ||
      !Number.isSafeInteger(order.totalNovara) || order.totalNovara !== order.quantity * order.unitPriceNovara) {
    return { accepted: false, reason: "invalid_amount" };
  }
  if (!Number.isSafeInteger(worldTick) || worldTick < order.createdAtWorldTick) return { accepted: false, reason: "invalid_time" };
  if (worldTick > order.expiresAtWorldTick) return { accepted: false, reason: "invalid_state" };
  return { accepted: true, value: { ...order, status: "accepted", version: order.version + 1 } };
}
