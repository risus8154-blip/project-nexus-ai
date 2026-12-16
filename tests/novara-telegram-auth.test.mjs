import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import novaraWorker, { verifyTelegramInitData } from "../worker/index.js";

globalThis.crypto ??= webcrypto;

const BOT_TOKEN = "123456789:novara-test-token-never-used-in-production";
const NOW = 1_800_000_000;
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

async function signedInitData({
  authDate = NOW,
  user = { id: 987654321, first_name: "NOVARA Test" },
  startParam = "ref_0123456789abcdef"
} = {}) {
  const fields = new URLSearchParams();
  fields.set("auth_date", String(authDate));
  fields.set("user", JSON.stringify(user));
  if (startParam !== null) fields.set("start_param", startParam);

  const dataCheckString = [...fields.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const secretKey = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  fields.set("hash", hex(await hmac(secretKey, dataCheckString)));
  return fields.toString();
}

test("accepts valid Telegram initData and returns the verified Telegram identity", async () => {
  const initData = await signedInitData();
  const result = await verifyTelegramInitData(initData, BOT_TOKEN, NOW);

  assert.deepEqual(result, {
    userId: "987654321",
    authDate: NOW,
    startParam: "ref_0123456789abcdef"
  });
});

test("rejects a modified signed user payload", async () => {
  const initData = await signedInitData();
  const tampered = initData.replace("987654321", "987654322");

  await assert.rejects(
    verifyTelegramInitData(tampered, BOT_TOKEN, NOW),
    /signature verification failed/
  );
});

test("rejects duplicate Telegram initData fields before signature acceptance", async () => {
  const initData = await signedInitData();
  await assert.rejects(
    verifyTelegramInitData(initData + "&auth_date=" + NOW, BOT_TOKEN, NOW),
    /duplicate fields/
  );
});

test("rejects expired Telegram initData", async () => {
  const initData = await signedInitData({ authDate: NOW - 301 });
  await assert.rejects(
    verifyTelegramInitData(initData, BOT_TOKEN, NOW),
    /expired/
  );
});

test("accepts Telegram initData exactly at the 300-second expiry boundary", async () => {
  const initData = await signedInitData({ authDate: NOW - 300 });
  const result = await verifyTelegramInitData(initData, BOT_TOKEN, NOW);
  assert.equal(result.userId, "987654321");
});

test("accepts Telegram initData exactly at the 30-second future-skew boundary", async () => {
  const initData = await signedInitData({ authDate: NOW + 30 });
  const result = await verifyTelegramInitData(initData, BOT_TOKEN, NOW);
  assert.equal(result.authDate, NOW + 30);
});

test("rejects signed Telegram initData with non-numeric or fractional auth_date", async () => {
  for (const authDate of ["not-a-timestamp", "1800000000.5", "0"]) {
    const initData = await signedInitData({ authDate });
    await assert.rejects(
      verifyTelegramInitData(initData, BOT_TOKEN, NOW),
      /timestamp is invalid|expired/
    );
  }
});

test("rejects Telegram initData timestamp beyond the allowed future skew", async () => {
  const initData = await signedInitData({ authDate: NOW + 31 });
  await assert.rejects(
    verifyTelegramInitData(initData, BOT_TOKEN, NOW),
    /expired/
  );
});

test("rejects a malformed or missing Telegram user identity", async () => {
  const malformed = await signedInitData({ user: { id: "987654321" } });
  await assert.rejects(
    verifyTelegramInitData(malformed, BOT_TOKEN, NOW),
    /valid Telegram user/
  );

  const missing = await signedInitData({ user: null });
  await assert.rejects(
    verifyTelegramInitData(missing, BOT_TOKEN, NOW),
    /valid Telegram user/
  );
});

test("rejects malformed signatures, missing bot configuration and oversized initData", async () => {
  const initData = await signedInitData();
  await assert.rejects(
    verifyTelegramInitData(initData.replace(/hash=[^&]+/, "hash=invalid"), BOT_TOKEN, NOW),
    /signature is missing or invalid/
  );
  await assert.rejects(
    verifyTelegramInitData(initData, "", NOW),
    /bot is not configured/
  );
  await assert.rejects(
    verifyTelegramInitData("x".repeat(4097), BOT_TOKEN, NOW),
    /missing or too large/
  );
});

test("rejects an empty initData payload", async () => {
  await assert.rejects(
    verifyTelegramInitData("", BOT_TOKEN, NOW),
    /missing or too large/
  );
});

import { createSessionToken, verifySessionToken } from "../worker/index.js";

const SESSION_SECRET = "novara-test-session-secret-with-32-plus-characters";

async function signedSessionPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = Buffer.from(await hmac(encoder.encode(SESSION_SECRET), encoded)).toString("base64url");
  return encoded + "." + signature;
}


test("creates and verifies a signed NOVARA session for the Telegram user", async () => {
  const token = await createSessionToken("987654321", SESSION_SECRET, NOW);
  assert.deepEqual(await verifySessionToken(token, SESSION_SECRET, NOW), {
    userId: "987654321"
  });
});

test("accepts a NOVARA session immediately before its 600-second expiry", async () => {
  const token = await createSessionToken("987654321", SESSION_SECRET, NOW);
  assert.equal((await verifySessionToken(token, SESSION_SECRET, NOW + 599)).userId, "987654321");
});

test("rejects a NOVARA session exactly at and after its expiry", async () => {
  const token = await createSessionToken("987654321", SESSION_SECRET, NOW);
  await assert.rejects(verifySessionToken(token, SESSION_SECRET, NOW + 600), /Session expired/);
  await assert.rejects(verifySessionToken(token, SESSION_SECRET, NOW + 601), /Session expired/);
});

test("rejects modified and wrong-secret NOVARA session signatures", async () => {
  const token = await createSessionToken("987654321", SESSION_SECRET, NOW);
  const [payload, signature] = token.split(".");
  const replacement = signature[0] === "A" ? "B" : "A";
  await assert.rejects(
    verifySessionToken(payload + "." + replacement + signature.slice(1), SESSION_SECRET, NOW),
    /signature is invalid/
  );
  await assert.rejects(
    verifySessionToken(token, SESSION_SECRET + "-wrong", NOW),
    /signature is invalid/
  );
});

test("rejects malformed, oversized and weakly configured NOVARA sessions", async () => {
  await assert.rejects(verifySessionToken("", SESSION_SECRET, NOW), /Session token is invalid/);
  await assert.rejects(verifySessionToken("one.two.three", SESSION_SECRET, NOW), /Session token is invalid/);
  await assert.rejects(verifySessionToken("x".repeat(2049), SESSION_SECRET, NOW), /Session token is invalid/);
  await assert.rejects(createSessionToken("987654321", "too-short", NOW), /signing secret is not configured/);
  await assert.rejects(verifySessionToken("a.b", "too-short", NOW), /Session token is invalid/);
});

test("rejects session tokens whose signed subject is not a valid Telegram user ID", async () => {
  for (const userId of ["0", "0987654321", "-1", "not-a-user", "9007199254740992"]) {
    const token = await createSessionToken(userId, SESSION_SECRET, NOW);
    await assert.rejects(verifySessionToken(token, SESSION_SECRET, NOW), /Session expired/);
  }
});

test("rejects correctly signed sessions with invalid claims or nonce", async () => {
  const valid = {
    sub: "987654321",
    iat: NOW,
    exp: NOW + 600,
    nonce: "123e4567-e89b-42d3-a456-426614174000"
  };
  const invalidPayloads = [
    { ...valid, nonce: "not-a-uuid" },
    { sub: valid.sub, iat: valid.iat, exp: valid.exp },
    { ...valid, exp: NOW + 601 },
    { ...valid, exp: NOW },
    { ...valid, iat: NOW + 31, exp: NOW + 631 },
    { ...valid, iat: 0 }
  ];
  for (const payload of invalidPayloads) {
    const token = await signedSessionPayload(payload);
    await assert.rejects(verifySessionToken(token, SESSION_SECRET, NOW), /Session expired/);
  }
});

test("rejects correctly signed session payloads that are not valid JSON objects", async () => {
  for (const payload of [null, [], "session", 42]) {
    const token = await signedSessionPayload(payload);
    await assert.rejects(verifySessionToken(token, SESSION_SECRET, NOW), /Session expired/);
  }
});



const workerEnv = (FETCH) => ({
  SUPABASE_URL: "https://novara-test.supabase.co",
  SUPABASE_AUDIT_URL: "https://novara-audit-test.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "novara-test-service-role-key",
  SUPABASE_AUDIT_SERVICE_ROLE_KEY: "novara-test-audit-service-role-key",
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  NOVARA_TURNSTILE_SITE_KEY: "novara-test-site-key",
  NOVARA_TURNSTILE_SECRET_KEY: "novara-test-turnstile-secret-with-32-characters",
  NOVARA_SESSION_SECRET: SESSION_SECRET,
  FETCH
});

test("protects /api/me against missing, malformed and non-Bearer session credentials", async () => {
  let upstreamCalls = 0;
  const env = workerEnv(async () => {
    upstreamCalls += 1;
    return Response.json({ ok: true, tokenBalance: 0 });
  });

  for (const authorization of [null, "Basic abc", "Bearer one.two.three", "Bearer invalid"]) {
    const headers = authorization ? { authorization } : {};
    const response = await novaraWorker.fetch(new Request("https://novara.test/api/me", {
      method: "POST",
      headers
    }), env);
    assert.equal(response.status, 401, String(authorization));
    assert.equal((await response.json()).ok, false);
  }
  assert.equal(upstreamCalls, 0, "unauthenticated requests must not reach Supabase");
});

test("rejects a validly-shaped session signed with another secret at the API boundary", async () => {
  let upstreamCalls = 0;
  const env = workerEnv(async () => {
    upstreamCalls += 1;
    return Response.json({ ok: true, tokenBalance: 0 });
  });
  const token = await createSessionToken("987654321", SESSION_SECRET + "-different");
  const response = await novaraWorker.fetch(new Request("https://novara.test/api/me", {
    method: "POST",
    headers: { authorization: "Bearer " + token }
  }), env);

  assert.equal(response.status, 401);
  assert.equal(upstreamCalls, 0);
});

test("uses only the Telegram identity from a verified session when calling the player API", async () => {
  const calls = [];
  const env = workerEnv(async (url, options) => {
    calls.push({ url, options });
    return Response.json({ ok: true, tokenBalance: 0 });
  });
  const token = await createSessionToken("987654321", SESSION_SECRET);
  const response = await novaraWorker.fetch(new Request("https://novara.test/api/me", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json"
    },
    body: JSON.stringify({ telegramUserId: "111111111", userId: "222222222" })
  }), env);

  assert.equal(response.status, 200);
  const statsCall = calls.find((call) => call.url.endsWith("/rpc/novara_get_player_stats"));
  const adjustmentCall = calls.find((call) => call.url.endsWith("/rpc/novara_farm_wallet_adjustment"));
  assert.ok(statsCall, "player stats RPC must be called");
  assert.ok(adjustmentCall, "wallet adjustment RPC must be called");
  assert.deepEqual(JSON.parse(statsCall.options.body), {
    p_telegram_user_id: "987654321"
  });
  assert.deepEqual(JSON.parse(adjustmentCall.options.body), {
    p_telegram_user_id: "987654321"
  });
  assert.equal(calls.length, 2);
});
