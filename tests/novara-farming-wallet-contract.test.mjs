import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { createSessionToken } from "../worker/index.js";

globalThis.crypto ??= webcrypto;

const secret = "novara-wallet-test-session-secret-at-least-32-characters";
const session = () => createSessionToken("123456789", secret);
const stats = {
  ok: true,
  tokenBalance: 100,
  points: 100,
  minedByYou: 100,
  todayPoints: 0,
  dailyMiningCount: 0,
  dailyMiningLimit: 12
};

async function requestMe(env) {
  const token = await session();
  return worker.fetch(new Request("https://novara.example/api/me", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + token
    },
    body: "{}"
  }), env);
}

function baseEnv(fetchRpc, farmingEnabled) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: secret,
    ...(farmingEnabled ? { NOVARA_FARMING_WALLET_ENABLED: "true" } : {}),
    FETCH: fetchRpc
  };
}

test("legacy wallet mode reads the neutral adjustment exactly once", async () => {
  const calls = [];
  const env = baseEnv(async (url, options) => {
    const name = new URL(String(url)).pathname.split("/").at(-1);
    calls.push(name);
    if (name === "novara_get_player_stats") return Response.json({ ...stats });
    if (name === "novara_wallet_balance_adjustment") return Response.json(7);
    return new Response("unexpected RPC", { status: 404 });
  }, false);

  const response = await requestMe(env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.tokenBalance, 107);
  assert.equal(body.points, 107);
  assert.deepEqual(calls, [
    "novara_get_player_stats",
    "novara_wallet_balance_adjustment"
  ]);
});

test("Farming wallet mode uses the combined Farming RPC once and never adds neutral adjustment twice", async () => {
  const calls = [];
  const env = baseEnv(async (url, options) => {
    const name = new URL(String(url)).pathname.split("/").at(-1);
    calls.push(name);
    if (name === "novara_get_player_stats") return Response.json({ ...stats });
    if (name === "novara_farm_wallet_adjustment") {
      // Represents farm-ledger delta (30) + neutral adjustment (7).
      return Response.json(37);
    }
    return new Response("unexpected RPC", { status: 404 });
  }, true);

  const response = await requestMe(env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.tokenBalance, 137);
  assert.equal(body.points, 137);
  assert.deepEqual(calls, [
    "novara_get_player_stats",
    "novara_farm_wallet_adjustment"
  ]);
  assert.equal(calls.includes("novara_wallet_balance_adjustment"), false);
});

test("Farming wallet mode does not silently fall back when the combined RPC fails", async () => {
  const calls = [];
  const env = baseEnv(async (url) => {
    const name = new URL(String(url)).pathname.split("/").at(-1);
    calls.push(name);
    if (name === "novara_get_player_stats") return Response.json({ ...stats });
    if (name === "novara_farm_wallet_adjustment") {
      return Response.json({ message: "function unavailable" }, { status: 404 });
    }
    if (name === "novara_wallet_balance_adjustment") return Response.json(7);
    return new Response("unexpected RPC", { status: 404 });
  }, true);

  const response = await requestMe(env);
  assert.equal(response.status, 503);
  assert.deepEqual(calls, [
    "novara_get_player_stats",
    "novara_farm_wallet_adjustment"
  ]);
});
