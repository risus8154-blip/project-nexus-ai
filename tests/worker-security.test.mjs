import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { buildSupabaseHeaders, verifyTelegramInitData, createSessionToken, verifySessionToken, verifyTurnstileToken } from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
async function sign(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function telegramFixture(botToken, authDate = Math.floor(Date.now() / 1000)) {
  const entries = [
    ["auth_date", String(authDate)],
    ["query_id", "AAExample"],
    ["user", JSON.stringify({ id: 123456789, first_name: "Test" })]
  ];
  const check = entries.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => k + "=" + v).join("\n");
  const secret = await sign(encoder.encode("WebAppData"), botToken);
  const signature = await sign(Uint8Array.from(secret.match(/../g).map((x) => parseInt(x, 16))), check);
  return new URLSearchParams([...entries, ["hash", signature]]).toString();
}

test("accepts valid Telegram initData and returns verified user id", async () => {
  const token = "123456:unit-test-bot-token";
  const initData = await telegramFixture(token);
  const verified = await verifyTelegramInitData(initData, token);
  assert.equal(verified.userId, "123456789");
});

test("rejects forged Telegram initData", async () => {
  const token = "123456:unit-test-bot-token";
  const initData = await telegramFixture(token);
  await assert.rejects(() => verifyTelegramInitData(initData + "&extra=forged", token), /signature/i);
});

test("rejects stale Telegram auth_date", async () => {
  const token = "123456:unit-test-bot-token";
  const initData = await telegramFixture(token, Math.floor(Date.now() / 1000) - 600);
  await assert.rejects(() => verifyTelegramInitData(initData, token), /expired/i);
});

test("issues and verifies a short-lived signed game session", async () => {
  const secret = "test-session-secret-that-is-at-least-32-characters";
  const deviceHash = "a".repeat(64);
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken("123456789", deviceHash, secret, now);
  const session = await verifySessionToken(token, secret, now + 1);
  assert.equal(session.userId, "123456789");
  assert.equal(session.deviceHash, deviceHash);
});

test("rejects tampered, expired and malformed game sessions", async () => {
  const secret = "test-session-secret-that-is-at-least-32-characters";
  const deviceHash = "b".repeat(64);
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken("123456789", deviceHash, secret, now);
  await assert.rejects(() => verifySessionToken(token + "tamper", secret, now + 1), /signature/i);
  await assert.rejects(() => verifySessionToken(token, secret, now + 601), /expired/i);
  const malformedUserToken = await createSessionToken("not-a-telegram-id", deviceHash, secret, now);
  await assert.rejects(() => verifySessionToken(malformedUserToken, secret, now + 1), /expired/i);
  await assert.rejects(() => verifySessionToken(token, "short", now + 1), /invalid/i);
});


test("uses the correct Supabase auth header for both modern and legacy keys", () => {
  const legacyKey = "eyJlegacy-service-role-jwt";
  const legacyHeaders = buildSupabaseHeaders(legacyKey, { "content-type": "application/json" });
  assert.equal(legacyHeaders.apikey, legacyKey);
  assert.equal(legacyHeaders.authorization, "Bearer " + legacyKey);
  assert.equal(legacyHeaders["content-type"], "application/json");

  const secretKey = "sb_secret_unit_test_key";
  const secretHeaders = buildSupabaseHeaders(secretKey, { "content-type": "application/json" });
  assert.equal(secretHeaders.apikey, secretKey);
  assert.equal(Object.hasOwn(secretHeaders, "authorization"), false);
  assert.equal(secretHeaders["content-type"], "application/json");
});

test("accepts only a Siteverify success with the expected action and hostname", async () => {
  const env = {
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async (url, options) => {
      assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
      assert.equal(options.method, "POST");
      const body = new URLSearchParams(options.body);
      assert.equal(body.get("secret"), env.NOVARA_TURNSTILE_SECRET_KEY);
      assert.equal(body.get("response"), "test-token-12345678901234567890");
      return new Response(JSON.stringify({
        success: true, action: "novara_game", hostname: "novara.example"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  };
  assert.equal(await verifyTurnstileToken("test-token-12345678901234567890", env, "novara.example"), true);
  assert.equal(await verifyTurnstileToken("test-token-12345678901234567890", env, "wrong.example"), false);
});

test("rejects Siteverify failure, wrong action, and missing secret", async () => {
  const base = {
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async () => new Response(JSON.stringify({
      success: true, action: "other_action", hostname: "novara.example"
    }), { status: 200 })
  };
  assert.equal(await verifyTurnstileToken("test-token-12345678901234567890", base, "novara.example"), false);
  assert.equal(await verifyTurnstileToken("short", base, "novara.example"), false);
  assert.equal(await verifyTurnstileToken("test-token-12345678901234567890", { FETCH: base.FETCH }, "novara.example"), false);
});

test("creates a game session from verified Telegram initData without biometric inputs", async () => {
  const botToken = "123456:unit-test-bot-token";
  const initData = await telegramFixture(botToken);
  let bindingPayload;
  const auditEvents = [];
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_SESSION_SECRET: "test-session-secret-that-is-at-least-32-characters",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async (url, options) => {
      if (String(url).includes("/rpc/novara_bind_device")) {
        bindingPayload = JSON.parse(options.body);
        return Response.json({ ok: true, existing: false });
      }
      if (String(url).includes("/novara_security_events")) {
        auditEvents.push(JSON.parse(options.body));
        return new Response(null, { status: 201 });
      }
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData })
  }), env);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.equal(typeof result.sessionToken, "string");
  assert.equal(bindingPayload.p_telegram_user_id, "123456789");
  assert.match(bindingPayload.p_device_id_hash, /^[a-f0-9]{64}$/);
  assert.match(bindingPayload.p_biometric_token_hash, /^[a-f0-9]{64}$/);
  assert.equal(auditEvents.some((event) => event.event_code === "telegram_account_bound"), true);
});


test("rejects duplicate Telegram initData fields before signature parsing", async () => {
  const botToken = "123456:unit-test-bot-token";
  const initData = await telegramFixture(botToken);
  await assert.rejects(
    () => verifyTelegramInitData(initData + "&auth_date=1", botToken),
    /duplicate fields/i
  );
});

test("rejects non-JSON API request bodies", async () => {
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_SESSION_SECRET: "test-session-secret-that-is-at-least-32-characters",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async () => { throw new Error("Network must not be called."); }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "not-json"
  }), env);
  assert.equal(response.status, 400);
});

test("fails closed and does not issue a session when the security audit write fails", async () => {
  const botToken = "123456:unit-test-bot-token";
  const initData = await telegramFixture(botToken);
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_SESSION_SECRET: "test-session-secret-that-is-at-least-32-characters",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async (url) => {
      if (String(url).includes("/rpc/novara_bind_device")) return Response.json({ ok: true, existing: false });
      if (String(url).includes("/novara_security_events")) return new Response("audit unavailable", { status: 503 });
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData })
  }), env);
  assert.equal(response.status, 503);
  const result = await response.json();
  assert.equal(result.ok, false);
  assert.equal(Object.hasOwn(result, "sessionToken"), false);
});
