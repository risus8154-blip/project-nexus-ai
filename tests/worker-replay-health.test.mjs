import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { webcrypto } from "node:crypto";
import worker, { TelegramInitDataReplayGuard } from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-replay-test-bot";
const SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
const USER_ID = "123456789";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function makeTelegramInitData({ userId = Number(USER_ID), queryId = "NOVARA_REPLAY_TEST", authDate = Math.floor(Date.now() / 1000) } = {}) {
  const entries = [
    ["auth_date", String(authDate)],
    ["query_id", queryId],
    ["user", JSON.stringify({ id: userId, first_name: "Replay Test" })]
  ];
  const check = entries.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const hash = toHex(await hmac(secret, check));
  return new URLSearchParams([...entries, ["hash", hash]]).toString();
}

function makeReplayNamespace() {
  const digests = new Set();
  const shards = new Set();
  return {
    digests,
    shards,
    idFromName(name) {
      shards.add(name);
      return name;
    },
    get(id) {
      return {
        fetch: async (request) => {
          const body = await request.json();
          const accepted = !digests.has(body.digest);
          digests.add(body.digest);
          return Response.json({ ok: true, accepted });
        }
      };
    }
  };
}

function makeLimiter(success = true, calls = []) {
  return {
    limit: async ({ key }) => {
      calls.push(key);
      return { success };
    }
  };
}

function makeEnv(overrides = {}) {
  const dbCalls = [];
  const auditEvents = [];
  const sessionCalls = [];
  const apiCalls = [];
  const env = {
    SUPABASE_URL: "https://staging-primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://staging-audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "staging-primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "staging-audit-test-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "staging-turnstile-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_RATE_LIMITING_REQUIRED: "true",
    NOVARA_INITDATA_REPLAY_REQUIRED: "true",
    TELEGRAM_INITDATA_REPLAY_GUARD: makeReplayNamespace(),
    NOVARA_SESSION_RATE_LIMITER: makeLimiter(true, sessionCalls),
    NOVARA_USER_API_LIMITER: makeLimiter(true, apiCalls),
    FETCH: async (url, options = {}) => {
      dbCalls.push({ url: String(url), body: options.body ? JSON.parse(options.body) : null });
      if (String(url).includes("/rpc/novara_bind_telegram_account")) {
        return Response.json({ ok: true, existing: false, referralStatus: "none" });
      }
      if (String(url).includes("/rpc/novara_get_player_stats")) return Response.json({ ok: true });
      if (String(url).includes("/novara_security_events")) {
        auditEvents.push(JSON.parse(options.body));
        return new Response(null, { status: 201 });
      }
      return new Response("unexpected request", { status: 404 });
    },
    ...overrides
  };
  return { env, dbCalls, auditEvents, sessionCalls, apiCalls };
}

test("SQLite replay Durable Object atomically accepts one claim and rejects concurrent duplicates", async () => {
  const rows = new Map();
  let transactions = 0;
  const sql = {
    exec(query, ...args) {
      const normalized = query.trim().toUpperCase();
      if (normalized.startsWith("CREATE TABLE") || normalized.startsWith("CREATE INDEX")) {
        return { toArray: () => [] };
      }
      if (normalized.startsWith("DELETE FROM TELEGRAM_INITDATA_REPLAY")) {
        const now = args[0];
        for (const [digest, row] of rows) {
          if (row.expiresAt <= now) rows.delete(digest);
        }
        return { toArray: () => [] };
      }
      if (normalized.startsWith("INSERT INTO TELEGRAM_INITDATA_REPLAY")) {
        const [digest, expiresAt] = args;
        if (rows.has(digest)) return { toArray: () => [] };
        rows.set(digest, { expiresAt });
        return { toArray: () => [{ digest }] };
      }
      throw new Error("Unexpected SQL in replay guard unit test.");
    }
  };
  const state = {
    storage: {
      sql,
      transactionSync(callback) {
        transactions += 1;
        return callback();
      }
    }
  };
  const guard = new TelegramInitDataReplayGuard(state);
  const digest = "a".repeat(64);
  const request = () => guard.fetch(new Request("https://replay-guard.test/claim", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ digest, expiresAt: Math.floor(Date.now() / 1000) + 300 })
  }));

  const responses = await Promise.all(Array.from({ length: 20 }, () => request()));
  const decisions = await Promise.all(responses.map((response) => response.json()));
  assert.equal(decisions.filter((decision) => decision.accepted === true).length, 1);
  assert.equal(decisions.filter((decision) => decision.accepted === false).length, 19);
  assert.equal(decisions.every((decision) => decision.ok === true), true);
  assert.equal(transactions, 20);
  assert.equal(rows.size, 1);
});

test("valid Telegram initData is accepted once, then replay is rejected before DB or API work", async () => {
  const { env, dbCalls, auditEvents, sessionCalls, apiCalls } = makeEnv();
  const initData = await makeTelegramInitData();
  const makeRequest = () => new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData })
  });

  const first = await worker.fetch(makeRequest(), env);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).ok, true);
  const callsAfterFirst = dbCalls.length;
  const auditAfterFirst = auditEvents.length;

  const replay = await worker.fetch(makeRequest(), env);
  assert.equal(replay.status, 409);
  assert.equal((await replay.json()).code, "telegram_initdata_replayed");
  assert.equal(dbCalls.length, callsAfterFirst);
  assert.equal(auditEvents.length, auditAfterFirst);
  assert.equal(sessionCalls.length, 2);
  assert.equal(apiCalls.length, 2);
});

test("Staging fails closed when the required Telegram replay binding is missing or unavailable", async () => {
  const missing = makeEnv({ TELEGRAM_INITDATA_REPLAY_GUARD: undefined });
  const missingResponse = await worker.fetch(new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await makeTelegramInitData() })
  }), missing.env);
  assert.equal(missingResponse.status, 503);
  assert.equal((await missingResponse.json()).code, "replay_guard_unavailable");
  assert.equal(missing.dbCalls.length, 0);
  assert.equal(missing.apiCalls.length, 1);

  const unavailable = makeEnv({
    TELEGRAM_INITDATA_REPLAY_GUARD: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => { throw new Error("simulated DO outage"); } })
    }
  });
  const unavailableResponse = await worker.fetch(new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await makeTelegramInitData({ queryId: "NOVARA_REPLAY_OUTAGE_TEST" }) })
  }), unavailable.env);
  assert.equal(unavailableResponse.status, 503);
  assert.equal((await unavailableResponse.json()).code, "replay_guard_unavailable");
  assert.equal(unavailable.dbCalls.length, 0);
  assert.equal(unavailable.apiCalls.length, 1);
});

test("public health endpoint does not make Primary or Audit database requests", async () => {
  let networkCalls = 0;
  const env = {
    SUPABASE_URL: "https://staging-primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://staging-audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "staging-primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "staging-audit-test-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "staging-turnstile-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async () => {
      networkCalls += 1;
      throw new Error("Public health must not probe external services.");
    }
  };
  const response = await worker.fetch(new Request("https://novara-staging.example/api/health"), env);
  assert.equal(response.status, 200);
  const health = await response.json();
  assert.equal(health.ok, true);
  assert.equal(health.configured, true);
  assert.equal(health.auditConfigured, true);
  assert.equal(health.turnstileConfigured, true);
  assert.equal(health.product, "NOVARA Telegram Mini Game");
  assert.equal(Object.hasOwn(health, "primaryReachable"), false);
  assert.equal(Object.hasOwn(health, "auditReachable"), false);
  assert.equal(networkCalls, 0);
});

test("Production and Preview stay without the Staging-only replay guard", () => {
  const production = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
  const staging = JSON.parse(fs.readFileSync("wrangler.staging.jsonc", "utf8"));
  const preview = fs.readFileSync("wrangler.preview.jsonc", "utf8");

  assert.equal(production.vars.NOVARA_INITDATA_REPLAY_REQUIRED, undefined);
  assert.equal(production.durable_objects, undefined);
  assert.equal(production.migrations, undefined);
  assert.equal(preview.includes('"durable_objects"'), false);
  assert.equal(preview.includes("NOVARA_INITDATA_REPLAY_REQUIRED"), false);
  assert.equal(staging.vars.NOVARA_INITDATA_REPLAY_REQUIRED, "true");
  assert.equal(staging.durable_objects.bindings.length, 1);
  assert.equal(staging.durable_objects.bindings[0].name, "TELEGRAM_INITDATA_REPLAY_GUARD");
  assert.equal(staging.durable_objects.bindings[0].class_name, "TelegramInitDataReplayGuard");
  assert.deepEqual(staging.migrations[0].new_sqlite_classes, ["TelegramInitDataReplayGuard"]);
});
