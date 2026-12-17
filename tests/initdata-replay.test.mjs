import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { NovaraInitDataReplayStore } from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-replay-test-bot";
const USER_ID = 987654321;
const SESSION_SECRET = "novara-replay-test-session-secret-at-least-32-characters";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}
function hex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function signedInitData() {
  const entries = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "NOVARA_REPLAY_TEST"],
    ["user", JSON.stringify({ id: USER_ID, first_name: "Replay Test" })]
  ];
  const check = entries.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const signature = hex(await hmac(secret, check));
  return new URLSearchParams([...entries, ["hash", signature]]).toString();
}

function makeReplayNamespace({ fail = false } = {}) {
  const used = new Set();
  const names = [];
  return {
    used,
    names,
    idFromName(name) { names.push(name); return name; },
    get(id) {
      return {
        fetch: async (_url, options) => {
          if (fail) throw new Error("simulated Durable Object outage");
          const body = JSON.parse(options.body);
          if (used.has(body.digest)) return Response.json({ ok: true, accepted: false }, { status: 409 });
          used.add(body.digest);
          return Response.json({ ok: true, accepted: true });
        }
      };
    }
  };
}

function makeEnv(overrides = {}) {
  const dbCalls = [];
  const env = {
    SUPABASE_URL: "https://staging-primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://staging-audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "staging-primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "staging-audit-test-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "staging-turnstile-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_INITDATA_REPLAY_REQUIRED: "true",
    NOVARA_INITDATA_REPLAY_STORE: makeReplayNamespace(),
    FETCH: async (url, options = {}) => {
      const path = new URL(String(url)).pathname;
      dbCalls.push(path);
      if (path.endsWith("/rpc/novara_bind_telegram_account")) {
        return Response.json({ ok: true, existing: false, referralStatus: "none" });
      }
      if (path.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
      return new Response("unexpected request", { status: 404 });
    },
    ...overrides
  };
  return { env, dbCalls };
}

function sessionRequest(initData) {
  return new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData })
  });
}

test("Staging accepts a signed Telegram initData exactly once", async () => {
  const initData = await signedInitData();
  const { env, dbCalls } = makeEnv();
  const first = await worker.fetch(sessionRequest(initData), env);
  assert.equal(first.status, 200);
  const body = await first.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.sessionToken, "string");
  assert.equal(env.NOVARA_INITDATA_REPLAY_STORE.used.size, 1);

  const replay = await worker.fetch(sessionRequest(initData), env);
  assert.equal(replay.status, 409);
  assert.equal((await replay.json()).code, "telegram_initdata_replayed");
  assert.equal(dbCalls.filter((path) => path.endsWith("/rpc/novara_bind_telegram_account")).length, 1);
});

test("reordered copies of the same signed Telegram initData are still detected as replay", async () => {
  const initData = await signedInitData();
  const params = [...new URLSearchParams(initData).entries()].reverse();
  const reordered = new URLSearchParams(params).toString();
  const { env } = makeEnv();
  const first = await worker.fetch(sessionRequest(initData), env);
  assert.equal(first.status, 200);
  const second = await worker.fetch(sessionRequest(reordered), env);
  assert.equal(second.status, 409);
  assert.equal((await second.json()).code, "telegram_initdata_replayed");
});

test("Staging fails closed if the replay Durable Object binding is missing", async () => {
  const { env, dbCalls } = makeEnv({ NOVARA_INITDATA_REPLAY_STORE: undefined });
  const response = await worker.fetch(sessionRequest(await signedInitData()), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "initdata_replay_protection_unavailable");
  assert.deepEqual(dbCalls, []);
});

test("Staging fails closed if the replay Durable Object is unavailable", async () => {
  const { env, dbCalls } = makeEnv({ NOVARA_INITDATA_REPLAY_STORE: makeReplayNamespace({ fail: true }) });
  const response = await worker.fetch(sessionRequest(await signedInitData()), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "initdata_replay_protection_unavailable");
  assert.deepEqual(dbCalls, []);
});

test("replay store rejects invalid methods and malformed records", async () => {
  const rows = new Map();
  let changes = 0;
  const ctx = {
    storage: {
      sql: {
        exec(statement, ...args) {
          if (statement.trimStart().startsWith("CREATE ")) return { toArray: () => [] };
          if (statement.trimStart().startsWith("DELETE ")) {
            const now = args[0];
            for (const [key, value] of rows) if (value <= now) rows.delete(key);
            return { toArray: () => [] };
          }
          if (statement.trimStart().startsWith("INSERT OR IGNORE")) {
            const [digest, expiresAt] = args;
            changes = rows.has(digest) ? 0 : 1;
            if (changes) rows.set(digest, expiresAt);
            return { toArray: () => [] };
          }
          if (statement.trimStart().startsWith("SELECT changes()")) return { toArray: () => [{ inserted: changes }] };
          throw new Error("Unexpected SQL statement: " + statement);
        }
      }
    }
  };
  const store = new NovaraInitDataReplayStore(ctx);
  const get = await store.fetch(new Request("https://do.internal/check"));
  assert.equal(get.status, 405);
  const invalid = await store.fetch(new Request("https://do.internal/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ digest: "not-a-digest", expiresAt: Math.floor(Date.now() / 1000) + 30 })
  }));
  assert.equal(invalid.status, 400);
});

test("replay store atomically accepts only one of two concurrent identical requests", async () => {
  const rows = new Map();
  let changes = 0;
  const ctx = {
    storage: {
      sql: {
        exec(statement, ...args) {
          if (statement.trimStart().startsWith("CREATE ")) return { toArray: () => [] };
          if (statement.trimStart().startsWith("DELETE ")) {
            const now = args[0];
            for (const [key, value] of rows) if (value <= now) rows.delete(key);
            return { toArray: () => [] };
          }
          if (statement.trimStart().startsWith("INSERT OR IGNORE")) {
            const [digest, expiresAt] = args;
            changes = rows.has(digest) ? 0 : 1;
            if (changes) rows.set(digest, expiresAt);
            return { toArray: () => [] };
          }
          if (statement.trimStart().startsWith("SELECT changes()")) return { toArray: () => [{ inserted: changes }] };
          throw new Error("Unexpected SQL statement: " + statement);
        }
      }
    }
  };
  const store = new NovaraInitDataReplayStore(ctx);
  const payload = { digest: "a".repeat(64), expiresAt: Math.floor(Date.now() / 1000) + 300 };
  const makeRequest = () => new Request("https://do.internal/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const responses = await Promise.all([store.fetch(makeRequest()), store.fetch(makeRequest())]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  assert.equal(rows.size, 1);
});
