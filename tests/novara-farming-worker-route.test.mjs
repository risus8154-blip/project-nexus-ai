import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-farming-route-contract-token";
const SESSION_SECRET = "novara-farming-route-contract-secret-at-least-32-chars";
const USER_ID = "123456789";
const ACTION_ID = "00000000-0000-4000-8000-000000000001";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function hex(bytes) {
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function signedInitData() {
  const fields = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "AA_NOVARA_FARMING_ROUTE"],
    ["user", JSON.stringify({ id: Number(USER_ID), first_name: "Farm" })]
  ];
  const check = fields.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const hash = hex(await hmac(secret, check));
  return new URLSearchParams([...fields, ["hash", hash]]).toString();
}

function makeEnv(fetchImpl) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-service-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-service-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: fetchImpl
  };
}

async function createSession(env) {
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await signedInitData() })
  }), env);
  assert.equal(response.status, 200);
  return (await response.json()).sessionToken;
}

function farmingStateForRpc(name) {
  const values = {
    novara_farm_get_state: { ok: true, farm: { landLevel: 1 }, tokenBalance: 10 },
    novara_farm_get_progression: { ok: true, progression: { xpLevel: 1 } },
    novara_farm_get_daily_board: { ok: true, dailyBoard: { orders: [] } },
    novara_farm_get_workshop_state: { ok: true, gathering: { wood: 0 } },
    novara_farm_get_animal_state: { ok: true, animals: [], maxAnimals: 2, barnLevel: 1, buildings: [] }
  };
  return values[name];
}

test("authenticated Farming state uses only the signed Telegram user and reads all state RPCs", async () => {
  const calls = [];
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) {
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.startsWith("/rest/v1/rpc/")) {
      const name = parsed.pathname.split("/").at(-1);
      const payload = JSON.parse(options.body || "{}");
      calls.push({ name, payload });
      return Response.json(farmingStateForRpc(name));
    }
    throw new Error("Unexpected backend request: " + parsed.pathname);
  });
  const token = await createSession(env);
  const response = await worker.fetch(new Request("https://novara.example/api/farming/state", {
    method: "POST",
    headers: { authorization: "Bearer " + token }
  }), env);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.farm.landLevel, 1);
  assert.deepEqual(calls.map(call => call.name), [
    "novara_farm_get_state",
    "novara_farm_get_progression",
    "novara_farm_get_daily_board",
    "novara_farm_get_workshop_state",
    "novara_farm_get_animal_state"
  ]);
  for (const call of calls) assert.deepEqual(call.payload, { p_telegram_user_id: USER_ID });
});

test("valid Farming seed purchase routes the verified user and action id to the SQL RPC", async () => {
  const calls = [];
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) {
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.startsWith("/rest/v1/rpc/")) {
      const name = parsed.pathname.split("/").at(-1);
      const payload = JSON.parse(options.body || "{}");
      calls.push({ name, payload });
      if (name === "novara_farm_action") return Response.json({ ok: true, action: "buy_seed" });
      return Response.json(farmingStateForRpc(name));
    }
    throw new Error("Unexpected backend request: " + parsed.pathname);
  });
  const token = await createSession(env);
  const response = await worker.fetch(new Request("https://novara.example/api/farming/action", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "buy_seed", cropId: "sunflower", actionId: ACTION_ID })
  }), env);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.deepEqual(body.actionResult, { ok: true, action: "buy_seed" });
  const action = calls.find(call => call.name === "novara_farm_action");
  assert.deepEqual(action.payload, {
    p_telegram_user_id: USER_ID,
    p_action: "buy_seed",
    p_plot_index: null,
    p_crop_id: "sunflower",
    p_action_id: ACTION_ID
  });
});

test("invalid Farming actions are rejected before the mutation RPC", async () => {
  const calls = [];
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) {
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.startsWith("/rest/v1/rpc/")) {
      calls.push(parsed.pathname.split("/").at(-1));
      return Response.json({ ok: true });
    }
    throw new Error("Unexpected backend request: " + parsed.pathname);
  });
  const token = await createSession(env);
  calls.length = 0;
  const response = await worker.fetch(new Request("https://novara.example/api/farming/action", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "plant", cropId: "sunflower", actionId: ACTION_ID })
  }), env);

  assert.equal(response.status, 400);
  assert.deepEqual(calls, []);
});

test("Farming routes reject missing signed sessions before any database request", async () => {
  let backendCalls = 0;
  const env = makeEnv(async () => {
    backendCalls += 1;
    throw new Error("Unexpected backend request");
  });
  const response = await worker.fetch(new Request("https://novara.example/api/farming/state", {
    method: "POST"
  }), env);
  assert.equal(response.status, 401);
  assert.equal(backendCalls, 0);
});
