import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { NovaraInitDataReplayStore, buildSupabaseHeaders, verifyTelegramInitData, createSessionToken, verifySessionToken, verifyTurnstileToken } from "../worker/index.js";
import { configureTelegramBot } from "../scripts/configure-telegram-bot.mjs";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
async function sign(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function telegramFixture(botToken, authDate = Math.floor(Date.now() / 1000), startParam = "") {
  const entries = [
    ["auth_date", String(authDate)],
    ["query_id", "AAExample"],
    ["user", JSON.stringify({ id: 123456789, first_name: "Test" })],
    ...(startParam ? [["start_param", startParam]] : [])
  ];
  const check = entries.slice().sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => k + "=" + v).join("\n");
  const secret = await sign(encoder.encode("WebAppData"), botToken);
  const signature = await sign(Uint8Array.from(secret.match(/../g).map((x) => parseInt(x, 16))), check);
  return new URLSearchParams([...entries, ["hash", signature]]).toString();
}

test("accepts valid Telegram initData and verifies its referral start parameter", async () => {
  const token = "123456:unit-test-bot-token";
  const initData = await telegramFixture(token, Math.floor(Date.now() / 1000), "ref_0123456789abcdef");
  const verified = await verifyTelegramInitData(initData, token);
  assert.equal(verified.userId, "123456789");
  assert.equal(verified.startParam, "ref_0123456789abcdef");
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
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken("123456789", secret, now);
  const session = await verifySessionToken(token, secret, now + 1);
  assert.equal(session.userId, "123456789");
  assert.deepEqual(Object.keys(session), ["userId"]);
});

test("rejects tampered, expired and malformed game sessions", async () => {
  const secret = "test-session-secret-that-is-at-least-32-characters";
  const now = Math.floor(Date.now() / 1000);
  const token = await createSessionToken("123456789", secret, now);
  await assert.rejects(() => verifySessionToken(token + "tamper", secret, now + 1), /signature/i);
  await assert.rejects(() => verifySessionToken(token, secret, now + 601), /expired/i);
  const malformedUserToken = await createSessionToken("not-a-telegram-id", secret, now);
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
  const initData = await telegramFixture(botToken, Math.floor(Date.now() / 1000), "ref_0123456789abcdef");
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
      if (String(url).includes("/rpc/novara_bind_telegram_account")) {
        bindingPayload = JSON.parse(options.body);
        return Response.json({ ok: true, existing: false, referralStatus: "linked" });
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
  assert.equal(result.referralStatus, "linked");
  assert.equal(bindingPayload.p_telegram_user_id, "123456789");
  assert.deepEqual(bindingPayload, { p_telegram_user_id: "123456789", p_referral_code: "ref_0123456789abcdef" });
  assert.equal(auditEvents.some((event) => event.event_code === "telegram_account_bound"), true);
});



test("Telegram /start referral deep link binds a verified new invitee before Mini App launch", async () => {
  const botToken = "123456:unit-test-bot-token";
  const webhookSecretBytes = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode("NOVARA_TELEGRAM_WEBHOOK_V1:" + botToken)
  );
  const webhookSecret = [...new Uint8Array(webhookSecretBytes)]
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");
  let bindingPayload;
  const telegramCalls = [];
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_MINIAPP_URL: "https://novara.example",
    FETCH: async (url, options) => {
      const target = String(url);
      if (target.includes("/rpc/novara_bind_telegram_account")) {
        bindingPayload = JSON.parse(options.body);
        return Response.json({ ok: true, existing: false, referralStatus: "linked" });
      }
      if (target.startsWith("https://api.telegram.org/")) {
        const method = target.split("/").at(-1);
        telegramCalls.push({ method, payload: JSON.parse(options.body) });
        return Response.json({
          ok: true,
          result: method === "sendMessage" ? { message_id: 1, chat: { id: 123456789 } } : true
        });
      }
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/telegram-webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": webhookSecret
    },
    body: JSON.stringify({
      message: {
        chat: { id: 123456789, type: "private" },
        from: { id: 123456789 },
        text: "/start ref_0123456789abcdef"
      }
    })
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(bindingPayload, {
    p_telegram_user_id: "123456789",
    p_referral_code: "ref_0123456789abcdef"
  });
  const sent = telegramCalls.find((call) => call.method === "sendMessage");
  assert.match(sent.payload.text, /referral invite has been linked/i);
  assert.equal(sent.payload.reply_markup.inline_keyboard[0][0].web_app.url, "https://novara.example");
});

test("Telegram referral webhook refuses a mismatched private-chat sender identity", async () => {
  const botToken = "123456:unit-test-bot-token";
  const webhookSecretBytes = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode("NOVARA_TELEGRAM_WEBHOOK_V1:" + botToken)
  );
  const webhookSecret = [...new Uint8Array(webhookSecretBytes)]
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");
  let calls = 0;
  const env = {
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_MINIAPP_URL: "https://novara.example",
    FETCH: async () => { calls += 1; return new Response("unexpected", { status: 404 }); }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/telegram-webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": webhookSecret
    },
    body: JSON.stringify({
      message: {
        chat: { id: 123456789, type: "private" },
        from: { id: 987654321 },
        text: "/start ref_0123456789abcdef"
      }
    })
  }), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ignored, true);
  assert.equal(calls, 0);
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
      if (String(url).includes("/rpc/novara_bind_telegram_account")) return Response.json({ ok: true, existing: false });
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


async function webhookSecretForTest(botToken) {
  const material = encoder.encode("NOVARA_TELEGRAM_WEBHOOK_V1:" + botToken);
  const digest = await crypto.subtle.digest("SHA-256", material);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("Telegram /start webhook sends a Web App button and sets the chat menu", async () => {
  const botToken = "123456:unit-test-bot-token";
  const webhookSecret = await webhookSecretForTest(botToken);
  const calls = [];
  const env = {
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_MINIAPP_URL: "https://novara.example",
    FETCH: async (url, options) => {
      calls.push({ url: String(url), payload: JSON.parse(options.body) });
      return Response.json({ ok: true, result: true });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/telegram/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": webhookSecret
    },
    body: JSON.stringify({
      update_id: 9001,
      message: {
        message_id: 1,
        text: "/start",
        from: { id: 123456789, is_bot: false },
        chat: { id: 123456789, type: "private" }
      }
    })
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /setChatMenuButton$/);
  assert.deepEqual(calls[0].payload.menu_button, {
    type: "web_app",
    text: "Play NOVARA",
    web_app: { url: "https://novara.example" }
  });
  assert.match(calls[1].url, /sendMessage$/);
  assert.equal(calls[1].payload.chat_id, 123456789);
  assert.deepEqual(calls[1].payload.reply_markup.inline_keyboard[0][0], {
    text: "🎮 Play NOVARA",
    web_app: { url: "https://novara.example" }
  });
});

test("Telegram webhook rejects requests without the derived secret before calling Bot API", async () => {
  let calls = 0;
  const botToken = "123456:unit-test-bot-token";
  const response = await worker.fetch(new Request("https://novara.example/telegram/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-bot-api-secret-token": "wrong-secret"
    },
    body: JSON.stringify({ update_id: 9002, message: { text: "/start", chat: { id: 1, type: "private" } } })
  }), {
    TELEGRAM_BOT_TOKEN: botToken,
    FETCH: async () => { calls += 1; return Response.json({ ok: true }); }
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { ok: false, error: "Unauthorized webhook request." });
  assert.equal(calls, 0);
});

test("Telegram webhook ignores non-private chats and unrelated updates", async () => {
  const botToken = "123456:unit-test-bot-token";
  const webhookSecret = await webhookSecretForTest(botToken);
  let calls = 0;
  const env = {
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_MINIAPP_URL: "https://novara.example",
    FETCH: async () => { calls += 1; return Response.json({ ok: true, result: true }); }
  };
  const response = await worker.fetch(new Request("https://novara.example/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": webhookSecret },
    body: JSON.stringify({
      update_id: 9003,
      message: { text: "/start", chat: { id: -100123, type: "supergroup" } }
    })
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, ignored: true });
  assert.equal(calls, 0);
});


test("Telegram setup configures webhook, enables message updates and sets the default Mini App menu", async () => {
  const calls = [];
  const token = "123456:unit-test-bot-token";
  const result = await configureTelegramBot({
    token,
    webhookUrl: "https://novara.example/telegram/webhook",
    miniAppUrl: "https://novara.example",
    fetchImpl: async (url, options) => {
      const method = String(url).split("/").at(-1);
      const payload = JSON.parse(options.body);
      calls.push({ method, payload });
      if (method === "getMe") {
        return Response.json({ ok: true, result: { is_bot: true, username: "NovaraTapGameBot" } });
      }
      if (method === "getWebhookInfo") {
        return Response.json({ ok: true, result: {
          url: "https://novara.example/telegram/webhook",
          allowed_updates: ["message"],
          pending_update_count: 0
        } });
      }
      return Response.json({ ok: true, result: true });
    }
  });
  assert.deepEqual(calls.map((call) => call.method), ["getMe", "setWebhook", "setChatMenuButton", "getWebhookInfo"]);
  assert.equal(calls[1].payload.url, "https://novara.example/telegram/webhook");
  assert.deepEqual(calls[1].payload.allowed_updates, ["message"]);
  assert.equal(calls[1].payload.drop_pending_updates, false);
  assert.match(calls[1].payload.secret_token, /^[a-f0-9]{64}$/);
  assert.deepEqual(calls[2].payload.menu_button, {
    type: "web_app",
    text: "Play NOVARA",
    web_app: { url: "https://novara.example" }
  });
  assert.deepEqual(result, {
    webhookUrl: "https://novara.example/telegram/webhook",
    miniAppUrl: "https://novara.example",
    allowedUpdates: ["message"],
    pendingUpdateCount: 0
  });
});

test("Telegram setup rejects a different bot identity before changing the webhook or menu", async () => {
  const calls = [];
  await assert.rejects(() => configureTelegramBot({
    token: "123456:unit-test-bot-token",
    webhookUrl: "https://novara.example/telegram/webhook",
    miniAppUrl: "https://novara.example",
    fetchImpl: async (url, options) => {
      const method = String(url).split("/").at(-1);
      calls.push(method);
      if (method === "getMe") {
        return Response.json({ ok: true, result: { is_bot: true, username: "SomeOtherBot" } });
      }
      return Response.json({ ok: true, result: true });
    }
  }), /expected @NovaraTapGameBot/i);
  assert.deepEqual(calls, ["getMe"]);
});

test("Telegram setup rejects non-HTTPS or query-bearing app URLs before making API calls", async () => {
  let calls = 0;
  await assert.rejects(() => configureTelegramBot({
    token: "123456:unit-test-bot-token",
    webhookUrl: "http://novara.example/telegram/webhook",
    miniAppUrl: "https://novara.example",
    fetchImpl: async () => { calls += 1; return Response.json({ ok: true, result: true }); }
  }), /HTTPS/i);
  await assert.rejects(() => configureTelegramBot({
    token: "123456:unit-test-bot-token",
    webhookUrl: "https://novara.example/telegram/webhook",
    miniAppUrl: "https://novara.example/?unsafe=1",
    fetchImpl: async () => { calls += 1; return Response.json({ ok: true, result: true }); }
  }), /clean HTTPS/i);
  assert.equal(calls, 0);
});


test("authenticated Telegram bootstrap registers and verifies the Staging webhook and Mini App menu", async () => {
  const botToken = "123456:unit-test-bot-token";
  const setupSecret = "S".repeat(64);
  const expectedTelegramSecret = await webhookSecretForTest(botToken);
  const calls = [];
  const env = {
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_WEBHOOK_SETUP_SECRET: setupSecret,
    NOVARA_MINIAPP_URL: "https://staging.novara.example",
    FETCH: async (url, options) => {
      const method = String(url).split("/").at(-1);
      const payload = JSON.parse(options.body);
      calls.push({ method, payload });
      if (method === "getMe") {
        return Response.json({ ok: true, result: { is_bot: true, username: "NovaraTapGameBot" } });
      }
      if (method === "getWebhookInfo") {
        return Response.json({ ok: true, result: {
          url: "https://staging.novara.example/api/telegram-webhook",
          allowed_updates: ["message"],
          pending_update_count: 0
        } });
      }
      return Response.json({ ok: true, result: true });
    }
  };
  const response = await worker.fetch(new Request("https://staging.novara.example/api/telegram-bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json", "x-novara-setup-secret": setupSecret },
    body: "{}"
  }), env);
  assert.equal(response.status, 200);
  const responseBody = await response.json();
  assert.deepEqual(responseBody, {
    ok: true,
    webhookVerified: true,
    webhookUrl: "https://staging.novara.example/api/telegram-webhook",
    miniAppUrl: "https://staging.novara.example",
    messageUpdatesEnabled: true
  });
  assert.equal(JSON.stringify(responseBody).includes(botToken), false);
  assert.deepEqual(calls.map((call) => call.method), ["getMe", "setWebhook", "setChatMenuButton", "getWebhookInfo"]);
  assert.equal(calls[1].payload.url, "https://staging.novara.example/api/telegram-webhook");
  assert.equal(calls[1].payload.secret_token, expectedTelegramSecret);
  assert.deepEqual(calls[1].payload.allowed_updates, ["message"]);
  assert.equal(calls[1].payload.drop_pending_updates, false);
  assert.deepEqual(calls[2].payload.menu_button, {
    type: "web_app",
    text: "Play NOVARA",
    web_app: { url: "https://staging.novara.example" }
  });
});

test("Telegram bootstrap registers the configured stable Mini App host when called through a unique Preview URL", async () => {
  const setupSecret = "S".repeat(64);
  const stableAppUrl = "https://novara-staging-e2e-project-nexus-ai.risus8154.workers.dev";
  const stableWebhookUrl = stableAppUrl + "/api/telegram-webhook";
  const calls = [];
  const env = {
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_WEBHOOK_SETUP_SECRET: setupSecret,
    NOVARA_MINIAPP_URL: stableAppUrl,
    FETCH: async (url, options) => {
      const method = String(url).split("/").at(-1);
      const payload = JSON.parse(options.body);
      calls.push({ method, payload });
      if (method === "getMe") {
        return Response.json({ ok: true, result: { is_bot: true, username: "NovaraTapGameBot" } });
      }
      if (method === "getWebhookInfo") {
        return Response.json({ ok: true, result: {
          url: stableWebhookUrl,
          allowed_updates: ["message"],
          pending_update_count: 0
        } });
      }
      return Response.json({ ok: true, result: true });
    }
  };
  const response = await worker.fetch(new Request("https://f3d8af99-project-nexus-ai.risus8154.workers.dev/api/telegram-bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json", "x-novara-setup-secret": setupSecret },
    body: "{}"
  }), env);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.webhookUrl, stableWebhookUrl);
  assert.equal(result.miniAppUrl, stableAppUrl);
  assert.deepEqual(calls.map((call) => call.method), ["getMe", "setWebhook", "setChatMenuButton", "getWebhookInfo"]);
  assert.equal(calls[1].payload.url, stableWebhookUrl);
});

test("Telegram bootstrap rejects missing or incorrect setup secrets before calling Bot API", async () => {
  let calls = 0;
  const request = () => new Request("https://staging.novara.example/api/telegram-bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json", "x-novara-setup-secret": "wrong-secret" },
    body: "{}"
  });
  const fetchMock = async () => { calls += 1; return Response.json({ ok: true, result: true }); };
  const missingSecret = await worker.fetch(request(), {
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    FETCH: fetchMock
  });
  assert.equal(missingSecret.status, 503);
  assert.deepEqual(await missingSecret.json(), { ok: false, error: "Telegram setup is not enabled." });

  const incorrectSecret = await worker.fetch(request(), {
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_WEBHOOK_SETUP_SECRET: "S".repeat(64),
    FETCH: fetchMock
  });
  assert.equal(incorrectSecret.status, 403);
  assert.deepEqual(await incorrectSecret.json(), { ok: false, error: "Unauthorized setup request." });
  assert.equal(calls, 0);
});

test("Telegram bootstrap fails if Telegram cannot verify the registered webhook", async () => {
  const botToken = "123456:unit-test-bot-token";
  const response = await worker.fetch(new Request("https://staging.novara.example/api/telegram-bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json", "x-novara-setup-secret": "S".repeat(64) },
    body: "{}"
  }), {
    TELEGRAM_BOT_TOKEN: botToken,
    NOVARA_WEBHOOK_SETUP_SECRET: "S".repeat(64),
    NOVARA_MINIAPP_URL: "https://staging.novara.example",
    FETCH: async (url, options) => {
      const method = String(url).split("/").at(-1);
      if (method === "getMe") {
        return Response.json({ ok: true, result: { is_bot: true, username: "NovaraTapGameBot" } });
      }
      if (method === "getWebhookInfo") {
        return Response.json({ ok: true, result: {
          url: "https://wrong.example/api/telegram-webhook",
          allowed_updates: ["message"]
        } });
      }
      return Response.json({ ok: true, result: true });
    }
  });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "Telegram webhook verification failed.",
    telegramError: "Telegram returned a different webhook URL or update list."
  });
});


test("player profile is saved only for the signed-in Telegram account and requires 18+ attestation", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  const calls = [];
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_SESSION_SECRET: sessionSecret,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async (url, options) => {
      calls.push({ url: String(url), payload: JSON.parse(options.body) });
      if (String(url).includes("/rpc/novara_save_player_profile")) {
        return Response.json({
          ok: true, profileComplete: true, playerName: "Test Player", ageYears: 18
        });
      }
      return new Response("unexpected", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/profile", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + sessionToken },
    body: JSON.stringify({
      playerName: "Test Player", ageYears: 18, adultAttested: true,
      telegramUserId: "987654321"
    })
  }), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).profileComplete, true);
  assert.deepEqual(calls[0].payload, {
    p_telegram_user_id: "123456789",
    p_player_name: "Test Player",
    p_age_years: 18,
    p_adult_attested: true
  });
});

test("under-18 profile attestation is rejected by the profile RPC response", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  let rpcCalls = 0;
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_SESSION_SECRET: sessionSecret,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async () => {
      rpcCalls += 1;
      return Response.json({
        ok: false, code: "age_restriction",
        error: "NOVARA is available only to players aged 18 or older."
      });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/profile", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + sessionToken },
    body: JSON.stringify({ playerName: "Test Player", ageYears: 17, adultAttested: true })
  }), env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "age_restriction");
  assert.equal(rpcCalls, 1);
});

test("manual referral entry uses the signed session identity and never accepts a client Telegram ID", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  let binding;
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_SESSION_SECRET: sessionSecret,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: async (url, options) => {
      assert.match(String(url), /rpc\/novara_apply_referral_code$/);
      binding = JSON.parse(options.body);
      return Response.json({ ok: true, referralStatus: "linked", hasInviter: true, canAddReferralCode: false });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/referral/apply", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + sessionToken },
    body: JSON.stringify({ referralCode: "ref_0123456789abcdef", telegramUserId: "987654321" })
  }), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).referralStatus, "linked");
  assert.deepEqual(binding, {
    p_telegram_user_id: "123456789",
    p_referral_code: "ref_0123456789abcdef"
  });
});

test("hourly mining claims use the verified Telegram session and are idempotent", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  const claimId = "a9a9a9a9-1111-4111-8111-a9a9a9a9a9a9";
  const seenClaims = new Set();
  const calls = [];
  let tokenBalance = 20;
  const snapshot = () => ({
    ok: true, tokenBalance, points: tokenBalance, minedByYou: tokenBalance,
    todayPoints: 1, dailyMiningCount: 1, dailyMiningLimit: 12,
    miningAvailable: false, nextMiningAt: "2026-12-12T13:00:00Z",
    referralCode: "0123456789abcdef", directReferrals: 0, networkReferrals: 0,
    referralRewards: 0, referralByLevel: [],
    referralRates: [
      { level: 1, percent: 3 }, { level: 2, percent: 2 }, { level: 3, percent: 1 },
      { level: 4, percent: 0.5 }, { level: 5, percent: 0.25 },
      { level: 6, percent: 0.125 }
    ],
    totalSupply: 10000000000, gamePool: 3000000000, poolUsed: tokenBalance,
    remainingPool: 3000000000 - tokenBalance, minedTotal: tokenBalance, referralDistributed: 0
  });
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: sessionSecret,
    FETCH: async (url, options) => {
      const path = new URL(String(url)).pathname;
      const payload = options?.body ? JSON.parse(options.body) : {};
      if (path.endsWith("/rpc/novara_claim_mining")) {
        calls.push({ name: "claim_mining", payload });
        if (seenClaims.has(payload.p_claim_id)) {
          return Response.json({ ...snapshot(), duplicate: true, awarded: 0 });
        }
        seenClaims.add(payload.p_claim_id);
        tokenBalance += 1;
        return Response.json({ ...snapshot(), duplicate: false, awarded: 1, referralDistributedThisClaim: 0 });
      }
      if (path.endsWith("/rpc/novara_get_player_stats")) {
        calls.push({ name: "get_stats", payload });
        return Response.json(snapshot());
      }
      if (path.endsWith("/rpc/novara_farm_wallet_adjustment")) {
        return Response.json(0);
      }
      return new Response("unexpected request", { status: 404 });
    }
  };

  const claimRequest = () => new Request("https://novara.example/api/mine", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + sessionToken
    },
    body: JSON.stringify({ claimId, telegramUserId: "999999999" })
  });
  const firstClaim = await worker.fetch(claimRequest(), env);
  assert.equal(firstClaim.status, 200);
  const firstBody = await firstClaim.json();
  assert.equal(firstBody.ok, true);
  assert.equal(firstBody.awarded, 1);
  assert.equal(firstBody.tokenBalance, 21);

  const replayedClaim = await worker.fetch(claimRequest(), env);
  assert.equal(replayedClaim.status, 200);
  const replayBody = await replayedClaim.json();
  assert.equal(replayBody.ok, true);
  assert.equal(replayBody.duplicate, true);
  assert.equal(replayBody.awarded, 0);
  assert.equal(replayBody.tokenBalance, 21);

  assert.deepEqual(calls.filter((call) => call.name === "claim_mining").map((call) => call.payload), [
    { p_telegram_user_id: "123456789", p_claim_id: claimId },
    { p_telegram_user_id: "123456789", p_claim_id: claimId }
  ]);

  tokenBalance = 22;
  const statsResponse = await worker.fetch(new Request("https://novara.example/api/me", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + sessionToken
    },
    body: "{}"
  }), env);
  assert.equal(statsResponse.status, 200);
  assert.equal((await statsResponse.json()).tokenBalance, 22);
  assert.deepEqual(calls.at(-1), {
    name: "get_stats",
    payload: { p_telegram_user_id: "123456789" }
  });
});


test("public tokenomics endpoint returns aggregate supply data without a player session", async () => {
  let rpcPayload;
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: "test-session-secret-that-is-at-least-32-characters",
    FETCH: async (url, options) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/rpc/novara_get_public_tokenomics")) {
        rpcPayload = JSON.parse(options.body);
        return Response.json({
          ok: true,
          totalSupply: 10000000000,
          gamePool: 3000000000,
          poolUsed: 4.125,
          remainingPool: 2999999995.875,
          minedTotal: 4,
          referralDistributed: 0.125,
          totalPlayers: 9,
          activePlayers24h: 4,
          activeMiners24h: 3
        });
      }
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/public-stats", {
    method: "GET"
  }), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.totalSupply, 10000000000);
  assert.equal(body.remainingPool, 2999999995.875);
  assert.equal(Object.hasOwn(body, "telegramUserId"), false);
  assert.deepEqual(rpcPayload, {});
});

test("missing or malformed NOVARA session returns 401 before database access", async () => {
  let calls = 0;
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: "test-session-secret-that-is-at-least-32-characters",
    FETCH: async () => { calls += 1; return new Response("unexpected request", { status: 404 }); }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/me", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  }), env);
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});

test("rolling 12-claim limit is handled as a normal game state and is security-audited", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  const calls = [];
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: sessionSecret,
    FETCH: async (url, options) => {
      const path = new URL(String(url)).pathname;
      const payload = options?.body ? JSON.parse(options.body) : {};
      calls.push({ path, payload });
      if (path.endsWith("/rpc/novara_claim_mining")) {
        return Response.json({ ok: false, code: "daily_limit", todayPoints: 12, dailyMiningCount: 12 });
      }
      if (path.endsWith("/novara_security_events")) return new Response(null, { status: 201 });
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/mine", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + sessionToken
    },
    body: JSON.stringify({ claimId: "b8b8b8b8-1111-4111-8111-b8b8b8b8b8b8" })
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: false, code: "daily_limit", todayPoints: 12, dailyMiningCount: 12 });
  const audit = calls.find((call) => call.path.endsWith("/novara_security_events"));
  assert.ok(audit);
  assert.equal(audit.payload.event_code, "daily_limit_reached");
  assert.equal(audit.payload.severity, "low");
});

test("Turnstile challenge solve uses the signed session identity and fixed server verification marker", async () => {
  const sessionSecret = "test-session-secret-that-is-at-least-32-characters";
  const sessionToken = await createSessionToken("123456789", sessionSecret);
  const challengeId = "c1c1c1c1-2222-4222-8222-c1c1c1c1c1c1";
  let solvePayload;
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_SESSION_SECRET: sessionSecret,
    FETCH: async (url, options) => {
      if (String(url) === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
        const form = new URLSearchParams(options.body);
        assert.equal(form.get("response"), "turnstile-test-token-12345678901234567890");
        return Response.json({
          success: true,
          action: "novara_game",
          hostname: "staging.novara.example"
        });
      }
      if (String(url).endsWith("/rpc/novara_solve_challenge")) {
        solvePayload = JSON.parse(options.body);
        return Response.json({ ok: true, solved: true });
      }
      return new Response("unexpected request", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://staging.novara.example/api/challenge/solve", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + sessionToken
    },
    body: JSON.stringify({
      challengeId,
      token: "turnstile-test-token-12345678901234567890",
      telegramUserId: "987654321",
      choice: "UNTRUSTED_CLIENT_VALUE"
    })
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, solved: true });
  assert.deepEqual(solvePayload, {
    p_telegram_user_id: "123456789",
    p_challenge_id: challengeId,
    p_choice: "TURNSTILE_VERIFIED"
  });
});



test("Durable Object replay store atomically accepts initData once and rejects reuse", async () => {
  const rows = new Map();
  let lastChanges = 0;
  const sql = {
    exec(statement, ...params) {
      if (/^CREATE TABLE|^CREATE INDEX/.test(statement.trim())) return { toArray: () => [] };
      if (statement.startsWith("DELETE FROM telegram_initdata_replays")) {
        const now = params[0];
        for (const [digest, expiresAt] of rows) if (expiresAt <= now) rows.delete(digest);
        return { toArray: () => [] };
      }
      if (statement.startsWith("INSERT OR IGNORE INTO telegram_initdata_replays")) {
        const [digest, expiresAt] = params;
        lastChanges = rows.has(digest) ? 0 : 1;
        if (lastChanges) rows.set(digest, expiresAt);
        return { toArray: () => [] };
      }
      if (statement.startsWith("SELECT changes()")) return { toArray: () => [{ inserted: lastChanges }] };
      throw new Error("Unexpected Durable Object SQL: " + statement);
    }
  };
  const store = new NovaraInitDataReplayStore({ storage: { sql } });
  const digest = "a".repeat(64);
  const expiresAt = Math.floor(Date.now() / 1000) + 120;
  const makeRequest = () => new Request("https://novara-replay.internal/check", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ digest, expiresAt })
  });
  const first = await store.fetch(makeRequest());
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { ok: true, accepted: true });
  const replay = await store.fetch(makeRequest());
  assert.equal(replay.status, 409);
  assert.deepEqual(await replay.json(), { ok: true, accepted: false });
});

test("session creation fails closed when required replay protection binding is absent", async () => {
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
    NOVARA_INITDATA_REPLAY_REQUIRED: "true",
    FETCH: async () => { throw new Error("Replay failure must stop before database binding."); }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData })
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "initdata_replay_protection_unavailable");
});

test("authenticated requests fail closed when required rate-limit bindings are absent", async () => {
  const secret = "test-session-secret-that-is-at-least-32-characters";
  const token = await createSessionToken("123456789", secret);
  const env = {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-key",
    TELEGRAM_BOT_TOKEN: "123456:unit-test-bot-token",
    NOVARA_SESSION_SECRET: secret,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    NOVARA_RATE_LIMITING_REQUIRED: "true",
    FETCH: async () => { throw new Error("Rate limit failure must stop before database access."); }
  };
  const response = await worker.fetch(new Request("https://novara.example/api/me", {
    method: "POST", headers: { authorization: "Bearer " + token }
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "rate_limiter_unavailable");
});
