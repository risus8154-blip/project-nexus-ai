import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

function makeCache() {
  const entries = new Map();
  return {
    entries,
    async match(key) {
      const value = entries.get(key.url);
      return value ? value.clone() : undefined;
    },
    async put(key, response) {
      entries.set(key.url, response.clone());
    }
  };
}

function makeEnv(cache, calls) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "test-telegram-token",
    NOVARA_SESSION_SECRET: "S".repeat(64),
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_HEALTH_CACHE: cache,
    FETCH: async (url) => {
      calls.push(String(url));
      if (String(url).includes("/rpc/novara_get_player_stats")) return Response.json({ ok: false, code: "account_review" });
      if (String(url).includes("/novara_security_events?")) return Response.json([]);
      return new Response("unexpected request", { status: 404 });
    }
  };
}

test("health endpoint caches the database reachability snapshot and avoids repeat Supabase calls", async () => {
  const cache = makeCache();
  const calls = [];
  const env = makeEnv(cache, calls);
  const first = await worker.fetch(new Request("https://novara-staging.example/api/health"), env);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.equal(firstBody.primaryReachable, true);
  assert.equal(firstBody.auditReachable, true);
  assert.match(first.headers.get("cache-control") || "", /max-age=15/);
  assert.equal(calls.length, 2);

  const second = await worker.fetch(new Request("https://novara-staging.example/api/health"), env);
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), firstBody);
  assert.equal(calls.length, 2);
});

test("health cache is isolated by Worker origin", async () => {
  const cache = makeCache();
  const calls = [];
  const env = makeEnv(cache, calls);
  await worker.fetch(new Request("https://staging-one.example/health"), env);
  await worker.fetch(new Request("https://staging-two.example/health"), env);
  assert.equal(calls.length, 4);
  assert.equal(cache.entries.size, 2);
});

test("health endpoint remains available when the optional cache fails", async () => {
  const calls = [];
  const cache = {
    async match() { throw new Error("cache unavailable"); },
    async put() { throw new Error("cache unavailable"); }
  };
  const response = await worker.fetch(
    new Request("https://novara-staging.example/health"),
    makeEnv(cache, calls)
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(calls.length, 2);
});
