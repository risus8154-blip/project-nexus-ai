const MAX_WRITE_SET_BYTES = 64 * 1024;
const MAX_PARTICIPANTS = 8;
const MAX_AGGREGATE_VERSIONS = 16;
const SNAPSHOT_RPC = "novara_npc_get_life_event_snapshot";
const COMMIT_RPC = "novara_npc_commit_life_event";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isNpcId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,95}$/.test(value);
}
function jsonByteLength(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
function validateSnapshotRequest(request) {
  if (!isRecord(request) ||
      typeof request.eventType !== "string" ||
      !/^[a-z_]{3,48}$/.test(request.eventType) ||
      !isNpcId(request.subjectNpcId) ||
      !Array.isArray(request.relatedNpcIds) ||
      request.relatedNpcIds.length > MAX_PARTICIPANTS - 1 ||
      request.relatedNpcIds.some((id) => !isNpcId(id)) ||
      new Set([request.subjectNpcId, ...request.relatedNpcIds]).size !== request.relatedNpcIds.length + 1 ||
      !Number.isSafeInteger(request.worldTick) || request.worldTick < 0) {
    throw new TypeError("Invalid NPC life-event snapshot request.");
  }
  return {
    p_event_type: request.eventType,
    p_subject_npc_id: request.subjectNpcId,
    p_related_npc_ids: request.relatedNpcIds,
    p_world_tick: request.worldTick
  };
}
function validateWriteSet(writeSet) {
  if (!isRecord(writeSet) || !isRecord(writeSet.event) ||
      !isRecord(writeSet.expectedAggregateVersions) ||
      !isRecord(writeSet.lifeHistoryByNpcId) ||
      !isRecord(writeSet.family) || !isRecord(writeSet.social) ||
      !Array.isArray(writeSet.domainEvents)) {
    throw new TypeError("Invalid NPC life-event write set.");
  }
  const participants = [writeSet.event.subjectNpcId, ...(writeSet.event.relatedNpcIds || [])];
  if (participants.length < 1 || participants.length > MAX_PARTICIPANTS ||
      participants.some((id) => !isNpcId(id)) ||
      new Set(participants).size !== participants.length) {
    throw new TypeError("Invalid NPC life-event participants.");
  }
  if (Object.keys(writeSet.expectedAggregateVersions).length > MAX_AGGREGATE_VERSIONS ||
      Object.values(writeSet.expectedAggregateVersions).some((version) =>
        !Number.isSafeInteger(version) || version < 0)) {
    throw new TypeError("Invalid NPC aggregate versions.");
  }
  if (participants.some((id) => !Object.hasOwn(writeSet.lifeHistoryByNpcId, id))) {
    throw new TypeError("NPC write set is missing a participant life history.");
  }
  if (writeSet.domainEvents.length > 1 ||
      writeSet.domainEvents.some((item) => !isRecord(item) ||
        !["employment", "business", "settlement"].includes(item.aggregateType) ||
        !isNpcId(item.aggregateId) ||
        typeof item.eventType !== "string" ||
        typeof item.eventId !== "string" ||
        !Number.isSafeInteger(item.worldTick) || item.worldTick < 0 ||
        !isRecord(item.payload))) {
    throw new TypeError("Invalid NPC domain outbox events.");
  }
  if (jsonByteLength(writeSet) > MAX_WRITE_SET_BYTES) {
    throw new RangeError("NPC life-event write set exceeds the persistence limit.");
  }
  return writeSet;
}

/**
 * Server-only adapter. Inject the Worker-owned supabaseRpc helper; never import
 * this module into a browser bundle or expose its methods as a client endpoint.
 * Snapshot and commit RPCs must be implemented by the reviewed SQL migration.
 */
export function createNpcLifeEventPersistence(supabaseRpc) {
  if (typeof supabaseRpc !== "function") throw new TypeError("A server Supabase RPC transport is required.");

  return {
    async loadSnapshot(env, request) {
      const args = validateSnapshotRequest(request);
      const result = await supabaseRpc(env, SNAPSHOT_RPC, args);
      if (!isRecord(result) || result.ok !== true || !isRecord(result.snapshot)) {
        return { ok: false, reason: "snapshot_unavailable" };
      }
      return { ok: true, snapshot: result.snapshot };
    },

    async commit(env, writeSet) {
      const safeWriteSet = validateWriteSet(writeSet);
      const result = await supabaseRpc(env, COMMIT_RPC, { p_write_set: safeWriteSet });
      if (!isRecord(result)) return { status: "unavailable" };
      if (result.ok === true && result.status === "committed") return { status: "committed" };
      if (result.code === "version_conflict") return { status: "conflict" };
      if (result.code === "duplicate_event") return { status: "duplicate" };
      if (result.code === "invalid_write_set") return { status: "invalid" };
      return { status: "unavailable" };
    }
  };
}

export const NPC_LIFE_EVENT_PERSISTENCE_LIMITS = Object.freeze({
  maxWriteSetBytes: MAX_WRITE_SET_BYTES,
  maxParticipants: MAX_PARTICIPANTS,
  maxAggregateVersions: MAX_AGGREGATE_VERSIONS
});
