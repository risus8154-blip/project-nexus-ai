import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-contract-test-token";
const SESSION_SECRET = "novara-contract-test-session-secret-at-least-32-chars";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function toHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function signedInitData({ userId = 123456789, authDate = Math.floor(Date.now() / 1000) } = {}) {
  const fields = [
    ["auth_date", String(authDate)],
    ["query_id", "AA_NOVARA_AUTH_CONTRACT"],
    ["user", JSON.stringify({ id: userId, first_name: "Contract" })]
  ];
  const checkString = fields
    .slice()
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const hash = toHex(await hmac(secret, checkString));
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

function sessionRequest(initData, extra = {}) {
  return new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData, ...extra })
  });
}

test("rejects forged Telegram identity before any database request", async () => {
  let backendCalls = 0;
  const env = makeEnv(async () => {
    backendCalls += 1;
    throw new Error("Unexpected backend call");
  });
  const response = await worker.fetch(sessionRequest(
    "auth_date=1&user=%7B%22id%22%3A999%7D&hash=" + "0".repeat(64),
    { telegramUserId: "123456789", playerId: "attacker-player", tokenBalance: 999999999 }
  ), env);

  assert.equal(response.status, 401);
  assert.equal((await response.json()).ok, false);
  assert.equal(backendCalls, 0);
});

test("rejects duplicate Telegram fields before any database request", async () => {
  const valid = await signedInitData();
  let backendCalls = 0;
  const env = makeEnv(async () => {
    backendCalls += 1;
    throw new Error("Unexpected backend call");
  });
  const response = await worker.fetch(
    sessionRequest(valid + "&user=" + encodeURIComponent(JSON.stringify({ id: 999999999 }))),
    env
  );

  assert.equal(response.status, 401);
  assert.equal(backendCalls, 0);
});

test("rejects expired Telegram initData before any database request", async () => {
  const expired = await signedInitData({ authDate: Math.floor(Date.now() / 1000) - 3600 });
  let backendCalls = 0;
  const env = makeEnv(async () => {
    backendCalls += 1;
    throw new Error("Unexpected backend call");
  });
  const response = await worker.fetch(sessionRequest(expired), env);

  assert.equal(response.status, 401);
  assert.equal(backendCalls, 0);
});

test("uses only the signed Telegram identity and requires the audit event before issuing a session", async () => {
  const initData = await signedInitData({ userId: 123456789 });
  let bindingPayload;
  const auditEvents = [];
  const env = makeEnv(async (url, options) => {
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

  const response = await worker.fetch(sessionRequest(initData, {
    telegramUserId: "999999999",
    playerId: "attacker-selected-player",
    tokenBalance: 999999999,
    ageYears: 99
  }), env);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.sessionToken, "string");
  assert.deepEqual(bindingPayload, {
    p_telegram_user_id: "123456789",
    p_referral_code: null
  });
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].telegram_user_id, 123456789);
  assert.equal(auditEvents[0].event_code, "telegram_account_bound");
});

test("does not issue a session when the required audit write fails", async () => {
  const initData = await signedInitData();
  const env = makeEnv(async (url) => {
    if (String(url).includes("/rpc/novara_bind_telegram_account")) {
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (String(url).includes("/novara_security_events")) {
      return new Response("audit unavailable", { status: 503 });
    }
    throw new Error("Unexpected backend request: " + String(url));
  });

  const response = await worker.fetch(sessionRequest(initData), env);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal("sessionToken" in body, false);
});
