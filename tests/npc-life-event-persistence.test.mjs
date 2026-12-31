import test from "node:test";
import assert from "node:assert/strict";
import {
  createNpcLifeEventPersistence,
  NPC_LIFE_EVENT_PERSISTENCE_LIMITS
} from "../worker/npc-life-event-persistence.js";

const env = { SUPABASE_URL: "https://staging.invalid", SUPABASE_SERVICE_ROLE_KEY: "not-used-by-fake" };
const writeSet = {
  event: { id: "event-1", subjectNpcId: "npc_mira", relatedNpcIds: ["npc_tovan"] },
  expectedAggregateVersions: {
    "npc:npc_mira": 2, "npc:npc_tovan": 4, "npc-family": 1, "npc-social": 7
  },
  lifeHistoryByNpcId: {
    npc_mira: { events: [], memories: [], version: 1 },
    npc_tovan: { events: [], memories: [], version: 1 }
  },
  family: { bonds: [], version: 1 },
  social: { relationships: [], version: 7 },
  domainEvents: []
};

test("loads a server-owned snapshot with bounded, validated NPC identifiers", async () => {
  const calls = [];
  const store = createNpcLifeEventPersistence(async (_env, name, args) => {
    calls.push({ name, args });
    return { ok: true, snapshot: { aggregateVersions: {} } };
  });
  const result = await store.loadSnapshot(env, {
    eventType: "marriage", subjectNpcId: "npc_mira",
    relatedNpcIds: ["npc_tovan"], worldTick: 12
  });
  assert.equal(result.ok, true);
  assert.equal(calls[0].name, "novara_npc_get_life_event_snapshot");
  assert.deepEqual(calls[0].args.p_related_npc_ids, ["npc_tovan"]);
});

test("rejects duplicate participants before any database call", async () => {
  let calls = 0;
  const store = createNpcLifeEventPersistence(async () => { calls += 1; return {}; });
  await assert.rejects(() => store.loadSnapshot(env, {
    eventType: "marriage", subjectNpcId: "npc_mira",
    relatedNpcIds: ["npc_mira"], worldTick: 1
  }), /Invalid NPC life-event snapshot request/);
  assert.equal(calls, 0);
});

test("commits one bounded write set through a single transaction RPC", async () => {
  const calls = [];
  const store = createNpcLifeEventPersistence(async (_env, name, args) => {
    calls.push({ name, args });
    return { ok: true, status: "committed" };
  });
  assert.deepEqual(await store.commit(env, writeSet), { status: "committed" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "novara_npc_commit_life_event");
  assert.deepEqual(calls[0].args.p_write_set, writeSet);
});

test("maps version conflicts and duplicate retries without retrying the write", async () => {
  for (const [rpcResult, expected] of [
    [{ ok: false, code: "version_conflict" }, "conflict"],
    [{ ok: false, code: "duplicate_event" }, "duplicate"]
  ]) {
    let calls = 0;
    const store = createNpcLifeEventPersistence(async () => { calls += 1; return rpcResult; });
    assert.deepEqual(await store.commit(env, writeSet), { status: expected });
    assert.equal(calls, 1);
  }
});

test("rejects malformed versions, missing participant state and oversized writes", async () => {
  const store = createNpcLifeEventPersistence(async () => {
    throw new Error("Database must not be called for invalid input");
  });
  await assert.rejects(() => store.commit(env, {
    ...writeSet,
    expectedAggregateVersions: { "npc:npc_mira": -1 }
  }), /Invalid NPC aggregate versions/);
  await assert.rejects(() => store.commit(env, {
    ...writeSet,
    lifeHistoryByNpcId: { npc_mira: {} }
  }), /missing a participant life history/);
  const oversized = {
    ...writeSet,
    event: { ...writeSet.event, payload: { note: "x".repeat(NPC_LIFE_EVENT_PERSISTENCE_LIMITS.maxWriteSetBytes) } }
  };
  await assert.rejects(() => store.commit(env, oversized), /exceeds the persistence limit/);
});

test("reports unavailable RPC results without exposing raw database errors", async () => {
  const store = createNpcLifeEventPersistence(async () => ({ message: "internal SQL detail" }));
  assert.deepEqual(await store.commit(env, writeSet), { status: "unavailable" });
  assert.deepEqual(await store.loadSnapshot(env, {
    eventType: "marriage", subjectNpcId: "npc_mira",
    relatedNpcIds: ["npc_tovan"], worldTick: 12
  }), { ok: false, reason: "snapshot_unavailable" });
});
