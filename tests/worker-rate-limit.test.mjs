import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { webcrypto } from "node:crypto";
import worker, { createSessionToken } from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-rate-limit-test-bot";
const SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";
const USER_ID = "123456789";

async function sign(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function telegramInitData(userId = Number(USER_ID)) {
  const entries = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "NOVARA_RATE_LIMIT_TEST"],
    ["user", JSON.stringify({ id: userId, first_name: "Rate Limit Test" })]
  ];
  const check = entries.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value).join("\n");
  const secretHex = await sign(encoder.encode("WebAppData"), BOT_TOKEN);
  const secretBytes = Uint8Array.from(secretHex.match(/../g).map((part) => Number.parseInt(part, 16)));
  const hash = await sign(secretBytes, check);
  return new URLSearchParams([...entries, ["hash", hash]]).toString();
}

function makeLimiter(success, calls = []) {
  return {
    limit: async ({ key }) => {
      calls.push(key);
      return { success };
    }
  };
}

function makeEnv(overrides = {}) {
  const dbCalls = [];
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
    NOVARA_SESSION_RATE_LIMITER: makeLimiter(true, sessionCalls),
    NOVARA_USER_API_LIMITER: makeLimiter(true, apiCalls),
    FETCH: async (url, options = {}) => {
      dbCalls.push({ url: String(url), body: options.body ? JSON.parse(options.body) : null });
      if (String(url).includes("/rpc/novara_bind_telegram_account")) {
        return Response.json({ ok: true, existing: false, referralStatus: "none" });
      }
      if (String(url).includes("/rpc/novara_get_player_stats")) return Response.json({ ok: true });
      if (String(url).includes("/novara_security_events")) return new Response(null, { status: 201 });
      return new Response("unexpected request", { status: 404 });
    },
    ...overrides
  };
  return { env, dbCalls, sessionCalls, apiCalls };
}

test("Staging rejects an authenticated session when its per-user session allowance is exceeded", async () => {
  const rejectedSessionCalls = [];
  const { env, dbCalls, apiCalls } = makeEnv({
    NOVARA_SESSION_RATE_LIMITER: makeLimiter(false, rejectedSessionCalls)
  });
  const response = await worker.fetch(new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await telegramInitData() })
  }), env);

  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal((await response.json()).code, "rate_limited");
  assert.deepEqual(rejectedSessionCalls, ["telegram:" + USER_ID]);
  assert.deepEqual(apiCalls, []);
  assert.deepEqual(dbCalls, []);
});

test("authenticated API quota uses only the Telegram ID from the verified signed session", async () => {
  const rejectedApiCalls = [];
  const { env, dbCalls, sessionCalls } = makeEnv({
    NOVARA_USER_API_LIMITER: makeLimiter(false, rejectedApiCalls)
  });
  const token = await createSessionToken(USER_ID, SESSION_SECRET);
  const response = await worker.fetch(new Request("https://novara-staging.example/api/me", {
    method: "POST",
    headers: { authorization: "Bearer " + token }
  }), env);

  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal((await response.json()).code, "rate_limited");
  assert.deepEqual(rejectedApiCalls, ["telegram:" + USER_ID]);
  assert.deepEqual(sessionCalls, []);
  assert.deepEqual(dbCalls, []);
});

test("Staging fails closed when a required rate-limit binding is absent", async () => {
  const { env, dbCalls, apiCalls } = makeEnv({ NOVARA_USER_API_LIMITER: undefined });
  const token = await createSessionToken(USER_ID, SESSION_SECRET);
  const response = await worker.fetch(new Request("https://novara-staging.example/api/me", {
    method: "POST",
    headers: { authorization: "Bearer " + token }
  }), env);

  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "rate_limiter_unavailable");
  assert.deepEqual(apiCalls, []);
  assert.deepEqual(dbCalls, []);
});

test("Staging fails closed when Cloudflare rate-limit service throws", async () => {
  const { env, dbCalls } = makeEnv({
    NOVARA_USER_API_LIMITER: { limit: async () => { throw new Error("simulated unavailable"); } }
  });
  const token = await createSessionToken(USER_ID, SESSION_SECRET);
  const response = await worker.fetch(new Request("https://novara-staging.example/api/me", {
    method: "POST",
    headers: { authorization: "Bearer " + token }
  }), env);

  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "rate_limiter_unavailable");
  assert.deepEqual(dbCalls, []);
});

test("invalid Telegram initData is rejected before consuming a Telegram-user rate-limit key", async () => {
  const { env, dbCalls, sessionCalls, apiCalls } = makeEnv();
  const response = await worker.fetch(new Request("https://novara-staging.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: "auth_date=1&user=%7B%22id%22%3A123456789%7D" })
  }), env);

  assert.equal(response.status, 401);
  assert.deepEqual(sessionCalls, []);
  assert.deepEqual(apiCalls, []);
  assert.deepEqual(dbCalls, []);
});

test("rate limiting is enabled only in the isolated Staging Wrangler config", () => {
  const production = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
  const staging = JSON.parse(fs.readFileSync("wrangler.staging.jsonc", "utf8"));

  assert.equal(production.vars.NOVARA_RATE_LIMITING_REQUIRED, undefined);
  assert.equal(production.ratelimits, undefined);
  assert.equal(staging.vars.NOVARA_RATE_LIMITING_REQUIRED, "true");
  assert.deepEqual(
    staging.ratelimits.map((binding) => binding.name).sort(),
    ["NOVARA_SESSION_RATE_LIMITER", "NOVARA_USER_API_LIMITER"].sort()
  );
  const namespaceIds = staging.ratelimits.map((binding) => binding.namespace_id);
  assert.equal(new Set(namespaceIds).size, namespaceIds.length);
  for (const id of namespaceIds) assert.match(id, /^[1-9][0-9]*$/);
  assert.deepEqual(
    staging.ratelimits.map((binding) => binding.simple.period),
    [60, 60]
  );
});
