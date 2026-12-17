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

function makeEnv(cache, calls, fetchImpl) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "test-telegram-token",
    NOVARA_SESSION_SECRET: "S".repeat(64),
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_PUBLIC_STATS_CACHE: cache,
    FETCH: fetchImpl || (async (url) => {
      calls.push(String(url));
      if (String(url).includes("/rpc/novara_get_public_tokenomics")) {
        return Response.json({ ok: true, totalSupply: 10_000_000_000, mineableSupply: 3_000_000_000 });
      }
      return new Response("unexpected request", { status: 404 });
    })
  };
}

async function publicStats(env, origin = "https://novara-staging.example") {
  return worker.fetch(new Request(origin + "/api/public-stats"), env);
}

test("public stats cache avoids repeat Supabase RPC calls", async () => {
  const cache = makeCache();
  const calls = [];
  const env = makeEnv(cache, calls);
  const first = await publicStats(env);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).mineableSupply, 3_000_000_000);
  assert.equal(first.headers.get("x-novara-cache-status"), "miss");
  assert.equal(calls.length, 1);
  assert.equal(cache.entries.size, 2);

  const second = await publicStats(env);
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("x-novara-cache-status"), "miss");
  assert.equal(calls.length, 1);
});

test("public stats cache is isolated by Worker origin", async () => {
  const cache = makeCache();
  const calls = [];
  const env = makeEnv(cache, calls);
  await publicStats(env, "https://staging-one.example");
  await publicStats(env, "https://staging-two.example");
  assert.equal(calls.length, 2);
  assert.equal(cache.entries.size, 4);
});

test("public stats returns a recent stale snapshot when Supabase is unavailable", async () => {
  const cache = makeCache();
  const calls = [];
  const env = makeEnv(cache, calls);
  await publicStats(env);
  cache.entries.delete("https://novara-staging.example/__novara_internal_public_stats_cache__");
  env.FETCH = async () => { throw new Error("Supabase unavailable"); };

  const response = await publicStats(env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-novara-cache-status"), "stale-fallback");
  assert.equal((await response.json()).mineableSupply, 3_000_000_000);
});

test("public stats remains available when optional cache operations fail", async () => {
  const calls = [];
  const cache = {
    async match() { throw new Error("cache unavailable"); },
    async put() { throw new Error("cache unavailable"); }
  };
  const response = await publicStats(makeEnv(cache, calls));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(calls.length, 1);
});

test("public stats fails closed when Supabase fails and no recent stale snapshot exists", async () => {
  const calls = [];
  const env = makeEnv(makeCache(), calls, async () => {
    calls.push("failed");
    throw new Error("Supabase unavailable");
  });
  const response = await publicStats(env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, false);
});
