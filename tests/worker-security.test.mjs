import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { buildSupabaseHeaders, verifyTelegramInitData, createSessionToken, verifySessionToken } from "../worker/index.js";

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
