import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-avatar-contract-token";
const SESSION_SECRET = "novara-avatar-contract-secret-at-least-32-characters";
const USER_ID = "123456789";
const DEFAULT_APPEARANCE = {
  "schemaVersion": 2,
  "faceWidth": 50,
  "jaw": 48,
  "eyeScale": 50,
  "eyeSpacing": 50,
  "eyeShape": 50,
  "browShape": 50,
  "nose": 50,
  "noseWidth": 50,
  "mouthWidth": 50,
  "lipFullness": 50,
  "earSize": 50,
  "bodyHeight": 50,
  "bodyBuild": 50,
  "shoulderWidth": 50,
  "torsoLength": 50,
  "legLength": 50,
  "skin": "#b97855",
  "hair": "#493027",
  "hairStyle": "short",
  "browStyle": "soft",
  "facialHair": "none",
  "outfitStyle": "traveler",
  "outfitColor": "#355c78",
  "accessory": "none"
};
const CUSTOM_APPEARANCE = {
  "schemaVersion": 2,
  "faceWidth": 72,
  "jaw": 61,
  "eyeScale": 64,
  "eyeSpacing": 56,
  "eyeShape": 45,
  "browShape": 60,
  "nose": 43,
  "noseWidth": 48,
  "mouthWidth": 55,
  "lipFullness": 52,
  "earSize": 40,
  "bodyHeight": 55,
  "bodyBuild": 58,
  "shoulderWidth": 62,
  "torsoLength": 51,
  "legLength": 57,
  "skin": "#dba47d",
  "hair": "#795039",
  "hairStyle": "braided",
  "browStyle": "arched",
  "facialHair": "stubble",
  "outfitStyle": "guard",
  "outfitColor": "#3f6b4f",
  "accessory": "shoulder-guard"
};

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}
function hex(bytes) { return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join(""); }
async function signedInitData() {
  const fields = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "AA_NOVARA_AVATAR"],
    ["user", JSON.stringify({ id: Number(USER_ID), first_name: "Avatar" })]
  ];
  const check = fields.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => key + "=" + value).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  return new URLSearchParams([...fields, ["hash", hex(await hmac(secret, check))]]).toString();
}
function makeEnv(fetchImpl) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-avatar-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-avatar-test-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: fetchImpl
  };
}
async function createSession(env) {
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await signedInitData() })
  }), env);
  assert.equal(response.status, 200);
  return (await response.json()).sessionToken;
}

test("avatar endpoint rejects missing sessions before database access", async () => {
  let calls = 0;
  const env = makeEnv(async () => { calls++; return new Response("unexpected", { status: 404 }); });
  const response = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "get" })
  }), env);
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});

test("avatar load uses only the signed Telegram account and disables caching", async () => {
  const calls = [];
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) return Response.json({ ok: true, existing: false });
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.endsWith("/rpc/novara_player_avatar_get")) {
      calls.push(JSON.parse(options.body));
      return Response.json({ ok: true, appearance: DEFAULT_APPEARANCE, version: 0 });
    }
    return new Response("unexpected request", { status: 404 });
  });
  const token = await createSession(env);
  const response = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "get" })
  }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true, appearance: DEFAULT_APPEARANCE, version: 0 });
  assert.deepEqual(calls, [{ p_telegram_user_id: USER_ID }]);
});

test("avatar save validates the exact appearance shape and binds identity from the session", async () => {
  const calls = [];
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) return Response.json({ ok: true, existing: false });
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.endsWith("/rpc/novara_player_avatar_save")) {
      const payload = JSON.parse(options.body);
      calls.push(payload);
      return Response.json({ ok: true, appearance: payload.p_appearance, version: 1 });
    }
    return new Response("unexpected request", { status: 404 });
  });
  const token = await createSession(env);
  const bad = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "save", appearance: { ...CUSTOM_APPEARANCE, unexpected: true }, expectedVersion: 0 })
  }), env);
  assert.equal(bad.status, 400);
  assert.deepEqual(calls, []);

  const spoofed = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "save", appearance: CUSTOM_APPEARANCE, expectedVersion: 0, telegramUserId: "999999999" })
  }), env);
  assert.equal(spoofed.status, 400);
  assert.deepEqual(calls, []);

  const good = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "save", appearance: CUSTOM_APPEARANCE, expectedVersion: 0 })
  }), env);
  assert.equal(good.status, 200);
  assert.equal((await good.json()).version, 1);
  assert.deepEqual(calls, [{
    p_telegram_user_id: USER_ID,
    p_appearance: CUSTOM_APPEARANCE,
    p_expected_version: 0
  }]);
});

test("avatar version conflicts return HTTP 409 instead of overwriting another device", async () => {
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) return Response.json({ ok: true, existing: false });
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.endsWith("/rpc/novara_player_avatar_save")) {
      return Response.json({ ok: false, code: "avatar_version_conflict", version: 4, appearance: CUSTOM_APPEARANCE });
    }
    return new Response("unexpected request", { status: 404 });
  });
  const token = await createSession(env);
  const response = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "save", appearance: CUSTOM_APPEARANCE, expectedVersion: 2 })
  }), env);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).version, 4);
});

test("avatar reset is account-scoped and versioned", async () => {
  let payload;
  const env = makeEnv(async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/rpc/novara_bind_telegram_account")) return Response.json({ ok: true, existing: false });
    if (parsed.pathname.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
    if (parsed.pathname.endsWith("/rpc/novara_player_avatar_reset")) {
      payload = JSON.parse(options.body);
      return Response.json({ ok: true, appearance: DEFAULT_APPEARANCE, version: 3 });
    }
    return new Response("unexpected request", { status: 404 });
  });
  const token = await createSession(env);
  const response = await worker.fetch(new Request("https://novara.example/api/player/avatar", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "reset", expectedVersion: 2 })
  }), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).version, 3);
  assert.deepEqual(payload, { p_telegram_user_id: USER_ID, p_expected_version: 2 });
});
