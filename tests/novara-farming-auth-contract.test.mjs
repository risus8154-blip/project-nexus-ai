import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function hex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function signedInitData(botToken, userId = 123456789) {
  const fields = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "AAContractTest"],
    ["user", JSON.stringify({ id: userId, first_name: "Contract" })]
  ];
  const dataCheckString = fields
    .slice()
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), botToken);
  const hash = hex(await hmac(secret, dataCheckString));
  return new URLSearchParams([...fields, ["hash", hash]]).toString();
}

function sessionEnv(fetchImpl) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:contract-test-bot-token",
    NOVARA_SESSION_SECRET: "contract-test-session-secret-at-least-32-chars",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: fetchImpl
  };
}

test("Farming session contract rejects forged Telegram identity before any backend call", async () => {
  let backendCalls = 0;
  const env = sessionEnv(async () => {
    backendCalls += 1;
    throw new Error("Unexpected backend request");
  });
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      initData: "auth_date=1&user=%7B%22id%22%3A999%7D&hash=" + "0".repeat(64),
      telegramUserId: "123456789",
      playerId: "999"
    })
  }), env);

  assert.equal(response.status, 400);
  assert.equal((await response.json()).ok, false);
  assert.equal(backendCalls, 0);
});

test("Farming session contract derives the bound account only from signed Telegram initData", async () => {
  const botToken = "123456:contract-test-bot-token";
  const initData = await signedInitData(botToken, 123456789);
  let bindingPayload;
  const auditEvents = [];
  const env = sessionEnv(async (url, options) => {
    const target = String(url);
    if (target.includes("/rpc/novara_bind_telegram_account")) {
      bindingPayload = JSON.parse(options.body);
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (target.includes("/novara_security_events")) {
      auditEvents.push(JSON.parse(options.body));
      return new Response(null, { status: 201 });
    }
    throw new Error("Unexpected backend request: " + target);
  });

  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      initData,
      telegramUserId: "999999999",
      playerId: "attacker-selected-player",
      tokenBalance: 999999999
    })
  }), env);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.sessionToken, "string");
  assert.deepEqual(bindingPayload, {
    p_telegram_user_id: "123456789",
    p_referral_code: null
  });
  assert.equal(auditEvents.some((event) => event.event_code === "telegram_account_bound"), true);
});
