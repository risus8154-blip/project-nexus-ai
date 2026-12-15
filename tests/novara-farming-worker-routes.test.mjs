import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { createSessionToken } from "../worker/index.js";

globalThis.crypto ??= webcrypto;

const sessionSecret = "novara-farming-test-session-secret-at-least-32-characters";
const envBase = () => ({
  SUPABASE_URL: "https://primary.supabase.co",
  SUPABASE_AUDIT_URL: "https://audit.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
  SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
  TELEGRAM_BOT_TOKEN: "123456:test-bot-token",
  NOVARA_SESSION_SECRET: sessionSecret,
  NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
  NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
  FETCH: async () => Response.json({ message: "unexpected RPC" }, { status: 404 })
});

async function farmingRequest(path, { token, body = {} } = {}) {
  return worker.fetch(new Request("https://novara.example" + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {})
    },
    body: JSON.stringify(body)
  }), envBase());
}

test("Farming endpoints reject requests without the shared signed Telegram session", async () => {
  const response = await farmingRequest("/api/farming/state");
  assert.equal(response.status, 401);
  const payload = await response.json();
  assert.equal(payload.ok, false);
});

test("Farming mutation payload validation runs before any database mutation", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const response = await farmingRequest("/api/farming/action", {
    token,
    body: { action: "mint_tokens", actionId: "00000000-0000-4000-8000-000000000001" }
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.code, "invalid_farming_action");
});

test("Farming state fails closed with 503 when its required database RPC is absent", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const response = await farmingRequest("/api/farming/state", { token });
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.match(payload.error, /database request failed/i);
});

test("Farming RPC business-rule failures map to meaningful HTTP statuses", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const cases = [
    ["insufficient_tokens", 409],
    ["player_not_eligible", 403],
    ["animal_not_found", 404],
    ["field_action_rate_limited", 429],
    ["land_economy_not_configured", 503]
  ];
  for (const [code, expectedStatus] of cases) {
    const env = envBase();
    env.FETCH = async () => Response.json({ ok: false, code });
    const response = await worker.fetch(new Request("https://novara.example/api/farming/upgrade", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token
      },
      body: JSON.stringify({ actionId: "00000000-0000-4000-8000-000000000001" })
    }), env);
    assert.equal(response.status, expectedStatus, code + " should map to HTTP " + expectedStatus);
    assert.equal((await response.json()).code, code);
  }
});

test("Farming state maps database network failures to a safe 503 without leaking upstream details", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const env = envBase();
  env.FETCH = async () => {
    throw new Error("sensitive upstream hostname and connection metadata");
  };
  const response = await worker.fetch(new Request("https://novara.example/api/farming/state", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + token
    },
    body: "{}"
  }), env);
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.deepEqual(payload, {
    ok: false,
    error: "NOVARA database request failed. Please retry."
  });
  assert.doesNotMatch(JSON.stringify(payload), /sensitive upstream|hostname|connection metadata/i);
});


const farmingMutationRoutes = [
  ["/api/farming/upgrade", "invalid_upgrade_request"],
  ["/api/farming/action", "invalid_farming_action"],
  ["/api/farming/fruit-action", "invalid_fruit_action"],
  ["/api/farming/workshop", "invalid_workshop_action"],
  ["/api/farming/fishing", "invalid_fishing_action"],
  ["/api/farming/cook", "invalid_cooking_action"],
  ["/api/farming/animals", "invalid_animal_action"],
  ["/api/farming/market", "invalid_market_action"],
  ["/api/farming/sell", "invalid_farming_sale"],
  ["/api/farming/delivery/claim", "invalid_delivery_claim"],
  ["/api/farming/chore/claim", "invalid_chore_claim"],
  ["/api/farming/daily-reward/claim", "invalid_daily_reward_claim"]
];

test("all 13 Farming routes require the existing signed Telegram session", async () => {
  const routes = ["/api/farming/state", ...farmingMutationRoutes.map(([path]) => path)];
  for (const path of routes) {
    const response = await farmingRequest(path);
    assert.equal(response.status, 401, path + " must reject an unsigned request");
    const payload = await response.json();
    assert.equal(payload.ok, false, path + " must return a structured auth failure");
  }
});

test("all Farming mutation routes reject empty payloads before calling any RPC", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  for (const [path, expectedCode] of farmingMutationRoutes) {
    const response = await farmingRequest(path, { token, body: {} });
    assert.equal(response.status, 400, path + " must reject an empty mutation");
    const payload = await response.json();
    assert.equal(payload.code, expectedCode, path + " must identify its validation failure");
  }
});
