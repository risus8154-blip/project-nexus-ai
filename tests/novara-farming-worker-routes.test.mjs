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

test("Farming state preserves eligibility and missing-farm statuses from every required sub-RPC", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const rpcNames = [
    "novara_farm_get_state",
    "novara_farm_get_progression",
    "novara_farm_get_daily_board",
    "novara_farm_get_workshop_state",
    "novara_farm_get_animal_state"
  ];
  const successPayloads = [
    { ok: true, plots: [], seeds: {}, inventory: {}, market: [], fruitPlots: [] },
    { ok: true, xp: 0, xpLevel: 1 },
    { ok: true, deliveries: [], chores: [] },
    { ok: true, gathering: {} },
    { ok: true, animals: [], buildings: {} }
  ];
  for (let failureIndex = 1; failureIndex < rpcNames.length; failureIndex += 1) {
    const env = envBase();
    env.FETCH = async (url) => {
      const name = String(url).split("/").pop();
      const index = rpcNames.indexOf(name);
      assert.notEqual(index, -1, "unexpected state RPC " + name);
      if (index === failureIndex) return Response.json({ ok: false, code: "player_not_eligible" });
      return Response.json(successPayloads[index]);
    };
    const response = await worker.fetch(new Request("https://novara.example/api/farming/state", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: "{}"
    }), env);
    assert.equal(response.status, 403, rpcNames[failureIndex] + " must preserve player eligibility rejection");
    assert.equal((await response.json()).code, "player_not_eligible");
  }

  const env = envBase();
  env.FETCH = async (url) => {
    const name = String(url).split("/").pop();
    if (name === "novara_farm_get_state") return Response.json(successPayloads[0]);
    return Response.json({ ok: false, code: "farm_not_found" });
  };
  const response = await worker.fetch(new Request("https://novara.example/api/farming/state", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + token },
    body: "{}"
  }), env);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).code, "farm_not_found");
});

test("Farming RPC business-rule failures map to meaningful HTTP statuses", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const cases = [
    // Invalid requests
    ["invalid_upgrade_request", 400],
    ["invalid_crop", 400],
    // Eligibility and missing-resource outcomes
    ["player_not_eligible", 403],
    ["animal_not_found", 404],
    ["delivery_not_found", 404],
    // Game-state/resource conflicts remain HTTP 409
    ["insufficient_tokens", 409],
    ["crop_out_of_season", 409],
    ["action_id_conflict", 409],
    // Cooldowns and daily caps are retryable/rate-limited
    ["field_action_rate_limited", 429],
    ["breeding_cooldown", 429],
    ["daily_sale_limit_reached", 429],
    ["xp_daily_cap_reached", 429],
    // Missing economy configuration is a server availability issue
    ["land_economy_not_configured", 503],
    ["daily_reward_not_configured", 503]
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


test("non-Farming RPC business failures map to client-safe HTTP statuses", async () => {
  const token = await createSessionToken("123456789", sessionSecret);
  const runRpcCase = async (path, body, code, expectedStatus, turnstile = false) => {
    const env = envBase();
    let calls = 0;
    env.FETCH = async () => {
      calls += 1;
      if (turnstile && calls === 1) {
        return Response.json({ success: true, action: "novara_game", hostname: "novara.example" });
      }
      return Response.json({ ok: false, code });
    };
    const response = await worker.fetch(new Request("https://novara.example" + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token
      },
      body: JSON.stringify(body)
    }), env);
    assert.equal(response.status, expectedStatus, path + " / " + code);
    assert.equal((await response.json()).code, code);
  };

  for (const code of ["account_review", "account_binding_required", "age_restriction"]) {
    await runRpcCase("/api/profile", {
      playerName: "Farmer", ageYears: 25, adultAttested: true
    }, code, 403);
  }
  await runRpcCase("/api/profile", {
    playerName: "Farmer", ageYears: 25, adultAttested: true
  }, "invalid_player_name", 400);

  for (const code of ["account_review", "profile_required", "account_binding_required"]) {
    await runRpcCase("/api/referral/apply", { referralCode: "0123456789abcdef" }, code, 403);
  }
  await runRpcCase("/api/referral/apply", { referralCode: "0123456789abcdef" }, "unknown_or_inactive_code", 404);
  await runRpcCase("/api/referral/apply", { referralCode: "0123456789abcdef" }, "referral_depth_exceeded", 409);
  await runRpcCase("/api/referral/apply", { referralCode: "bad" }, "invalid_referral_code", 400);

  await runRpcCase("/api/mine", { claimId: "00000000-0000-4000-8000-000000000001" }, "invalid_mining_claim", 400);
  await runRpcCase("/api/mine", { claimId: "00000000-0000-4000-8000-000000000001" }, "profile_required", 403);
  await runRpcCase("/api/mine", { claimId: "00000000-0000-4000-8000-000000000001" }, "cooldown", 200);

  await runRpcCase("/api/challenge/solve", {
    challengeId: "00000000-0000-4000-8000-000000000001", token: "T".repeat(30)
  }, "invalid_challenge", 400, true);
  await runRpcCase("/api/challenge/solve", {
    challengeId: "00000000-0000-4000-8000-000000000001", token: "T".repeat(30)
  }, "challenge_expired", 200, true);
  await runRpcCase("/api/challenge/solve", {
    challengeId: "00000000-0000-4000-8000-000000000001", token: "T".repeat(30)
  }, "account_binding_required", 403, true);
  await runRpcCase("/api/challenge/solve", {
    challengeId: "00000000-0000-4000-8000-000000000001", token: "T".repeat(30)
  }, "profile_required", 403, true);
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
