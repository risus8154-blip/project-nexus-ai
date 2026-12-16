import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyTelegramInitData } from "../worker/index.js";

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
