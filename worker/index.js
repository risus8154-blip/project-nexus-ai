import { createFarmingRouter } from "./farming-routes.js";
const MAX_BODY_BYTES = 8 * 1024;
const TELEGRAM_AUTH_TTL_SECONDS = 300;
const MAX_FUTURE_SKEW_SECONDS = 30;
const SESSION_TTL_SECONDS = 600;


class ReplayProtectionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ReplayProtectionError";
    this.status = status;
    this.code = code;
  }
}

export class NovaraInitDataReplayStore {
  constructor(ctx) {
    this.ctx = ctx;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS telegram_initdata_replays (
        digest TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      )
    `);
    this.ctx.storage.sql.exec(
      "CREATE INDEX IF NOT EXISTS telegram_initdata_replays_expiry_idx ON telegram_initdata_replays(expires_at)"
    );
  }

  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ ok: false, error: "Method not allowed." }, { status: 405 });
    }
    let body;
    try { body = await request.json(); }
    catch { return Response.json({ ok: false, error: "Invalid replay record." }, { status: 400 }); }
    const digest = body?.digest;
    const expiresAt = body?.expiresAt;
    const now = Math.floor(Date.now() / 1000);
    if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest) ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + TELEGRAM_AUTH_TTL_SECONDS + MAX_FUTURE_SKEW_SECONDS) {
      return Response.json({ ok: false, error: "Invalid replay record." }, { status: 400 });
    }

    // Synchronous SQLite statements with no await between them make the
    // unique-key insert an atomic one-time-use gate for concurrent requests.
    this.ctx.storage.sql.exec("DELETE FROM telegram_initdata_replays WHERE expires_at <= ?", now);
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO telegram_initdata_replays (digest, expires_at) VALUES (?, ?)",
      digest,
      expiresAt
    );
    const inserted = this.ctx.storage.sql.exec("SELECT changes() AS inserted").toArray()[0]?.inserted === 1;
    return Response.json({ ok: true, accepted: inserted }, { status: inserted ? 200 : 409 });
  }
}

class RateLimitEnforcementError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "RateLimitEnforcementError";
    this.status = status;
    this.code = code;
  }
}

async function consumeRateLimit(env, bindingName, userId) {
  if (env.NOVARA_RATE_LIMITING_REQUIRED !== "true") return;

  const limiter = env[bindingName];
  if (!limiter || typeof limiter.limit !== "function") {
    throw new RateLimitEnforcementError(
      503,
      "rate_limiter_unavailable",
      "NOVARA security rate limiting is temporarily unavailable. Please retry later."
    );
  }

  let decision;
  try {
    decision = await limiter.limit({ key: "telegram:" + String(userId) });
  } catch {
    throw new RateLimitEnforcementError(
      503,
      "rate_limiter_unavailable",
      "NOVARA security rate limiting is temporarily unavailable. Please retry later."
    );
  }

  if (!decision || typeof decision.success !== "boolean") {
    throw new RateLimitEnforcementError(
      503,
      "rate_limiter_unavailable",
      "NOVARA security rate limiting is temporarily unavailable. Please retry later."
    );
  }
  if (!decision.success) {
    throw new RateLimitEnforcementError(
      429,
      "rate_limited",
      "Too many requests. Please wait before trying again."
    );
  }
}

async function enforceAuthenticatedRateLimits(env, userId, { session = false } = {}) {
  if (env.NOVARA_RATE_LIMITING_REQUIRED !== "true") return;
  // A session request is counted only after Telegram's initData signature is verified.
  if (session) await consumeRateLimit(env, "NOVARA_SESSION_RATE_LIMITER", userId);
  // All authenticated routes share one per-Telegram-user allowance.
  await consumeRateLimit(env, "NOVARA_USER_API_LIMITER", userId);
}

function json(body, status = 200, headers = {}) {
  return securityHeaders(new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, private",
      "x-content-type-options": "nosniff",
      ...headers
    }
  }));
}
function hex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function base64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64url(value) {
  const remainder = value.length % 4;
  if (remainder === 1) throw new Error("Invalid session token encoding.");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - remainder) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

export async function verifyTelegramInitData(initData, botToken, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof initData !== "string" || !initData || initData.length > 4096) throw new Error("Telegram session data is missing or too large.");
  if (typeof botToken !== "string" || !botToken) throw new Error("Telegram bot is not configured.");
  const params = new URLSearchParams(initData);
  const seenKeys = new Set();
  for (const [key] of params) {
    if (seenKeys.has(key)) throw new Error("Telegram session contains duplicate fields.");
    seenKeys.add(key);
  }
  const suppliedHash = params.get("hash") || "";
  if (!/^[a-f0-9]{64}$/i.test(suppliedHash)) throw new Error("Telegram signature is missing or invalid.");
  const pairs = [...params.entries()].filter(([key]) => key !== "hash").sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const dataCheckString = pairs.map(([key, value]) => key + "=" + value).join("\n");
  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const expected = hex(await hmac(secretKey, dataCheckString));
  if (!constantTimeEqual(expected.toLowerCase(), suppliedHash.toLowerCase())) {
    throw new Error("Telegram session signature verification failed.");
  }
  const authDate = Number(params.get("auth_date"));
  if (!Number.isSafeInteger(authDate) || authDate <= 0) throw new Error("Telegram session timestamp is invalid.");
  if (authDate > nowSeconds + MAX_FUTURE_SKEW_SECONDS || nowSeconds - authDate > TELEGRAM_AUTH_TTL_SECONDS) {
    throw new Error("Telegram session has expired. Reopen the Mini App.");
  }
  let user;
  try { user = JSON.parse(params.get("user") || "null"); }
  catch { throw new Error("Telegram user data is invalid."); }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0 || user.id > Number.MAX_SAFE_INTEGER) {
    throw new Error("A valid Telegram user is required.");
  }
  return { userId: String(user.id), authDate, startParam: params.get("start_param") || "" };
}

async function createSessionToken(userId, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret || secret.length < 32) throw new Error("NOVARA session signing secret is not configured.");
  const payload = { sub: String(userId), iat: nowSeconds, exp: nowSeconds + SESSION_TTL_SECONDS, nonce: crypto.randomUUID() };
  const encoded = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = base64url(await hmac(new TextEncoder().encode(secret), encoded));
  return encoded + "." + signature;
}
async function verifySessionToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== "string" || token.length > 2048 || typeof secret !== "string" || secret.length < 32) throw new Error("Session token is invalid.");
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("Session token is invalid.");
  const expected = base64url(await hmac(new TextEncoder().encode(secret), parts[0]));
  if (!constantTimeEqual(expected, parts[1])) throw new Error("Session token signature is invalid.");
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(fromBase64url(parts[0]))); }
  catch { throw new Error("Session token payload is invalid."); }
  if (!payload || typeof payload.sub !== "string" || !/^[1-9][0-9]{0,15}$/.test(payload.sub) ||
      !Number.isSafeInteger(Number(payload.sub)) ||
      !Number.isSafeInteger(payload.exp) || !Number.isSafeInteger(payload.iat) ||
      payload.iat <= 0 || payload.exp <= payload.iat || payload.exp <= nowSeconds ||
      payload.iat > nowSeconds + MAX_FUTURE_SKEW_SECONDS || payload.exp - payload.iat > SESSION_TTL_SECONDS ||
      typeof payload.nonce !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.nonce)) {
    throw new Error("Session expired. Reopen NOVARA from Telegram.");
  }
  return { userId: payload.sub };
}
async function parseJson(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) throw new Error("Content-Type application/json is required.");
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) throw new Error("Request is too large.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) throw new Error("Request is too large.");
  try { return JSON.parse(text); } catch { throw new Error("A valid JSON body is required."); }
}
function buildSupabaseHeaders(key, extra = {}) {
  const headers = { ...extra, apikey: key };
  // Modern Supabase secret keys are not JWTs; never send them as Bearer tokens.
  // Legacy service_role keys remain supported during migration.
  if (!String(key).startsWith("sb_secret_")) {
    headers.authorization = "Bearer " + key;
  }
  return headers;
}

function configured(env) {
  const supabaseUrl = String(env.SUPABASE_URL || "");
  const sessionSecret = String(env.NOVARA_SESSION_SECRET || "");
  const auditUrl = String(env.SUPABASE_AUDIT_URL || "");
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl) &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(auditUrl) &&
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY) &&
    Boolean(env.SUPABASE_AUDIT_SERVICE_ROLE_KEY) &&
    Boolean(env.TELEGRAM_BOT_TOKEN) &&
    Boolean(env.NOVARA_TURNSTILE_SITE_KEY) &&
    String(env.NOVARA_TURNSTILE_SECRET_KEY || "").length >= 32 &&
    sessionSecret.length >= 32;
}

const DEFAULT_NOVARA_MINIAPP_URL = "https://novara-telegram-mini-game.risus8154.workers.dev";

function novaraMiniAppUrl(env) {
  const value = String(env.NOVARA_MINIAPP_URL || DEFAULT_NOVARA_MINIAPP_URL);
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error("NOVARA Mini App URL is invalid."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("NOVARA Mini App URL must be a clean HTTPS URL.");
  }
  return parsed.toString().replace(/\/$/, "");
}

async function expectedTelegramWebhookSecret(botToken) {
  const material = new TextEncoder().encode("NOVARA_TELEGRAM_WEBHOOK_V1:" + botToken);
  return hex(await crypto.subtle.digest("SHA-256", material));
}

async function callTelegramBotApi(env, method, payload) {
  const token = String(env.TELEGRAM_BOT_TOKEN || "");
  if (!token) return { ok: false, error: "Telegram bot is not configured." };
  const request = env.FETCH || fetch;
  let response;
  try {
    response = await request("https://api.telegram.org/bot" + token + "/" + method, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    console.error("NOVARA Telegram API request failed:", method);
    return { ok: false, error: "Network request to Telegram failed." };
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) {
    const errorCode = Number.isInteger(result?.error_code) ? result.error_code : response.status;
    const description = typeof result?.description === "string"
      ? result.description.slice(0, 240)
      : "Telegram API rejected the request.";
    console.error("NOVARA Telegram API rejected request:", method, errorCode, description);
    return { ok: false, error: description, errorCode };
  }
  return { ok: true, result: result.result };
}

async function handleTelegramUpdate(update, env) {
  const message = update?.message;
  const chat = message?.chat;
  if (!message || chat?.type !== "private" || !Number.isSafeInteger(chat.id) ||
      typeof message.text !== "string") {
    return json({ ok: true, ignored: true });
  }

  if (!Number.isSafeInteger(message.from?.id) || message.from.id <= 0 || message.from.id !== chat.id) {
    return json({ ok: true, ignored: true });
  }
  const command = message.text.trim();
  const parts = command.split(/\s+/, 2);
  const commandName = parts[0].split("@", 1)[0].toLowerCase();
  const startPayload = parts[1] || "";
  const isStart = commandName === "/start";
  const isHelp = commandName === "/help";
  if (!isStart && !isHelp) return json({ ok: true, ignored: true });

  let referralNotice = "";
  if (isStart && /^ref_[a-f0-9]{16}$/i.test(startPayload)) {
    try {
      const binding = await supabaseRpc(env, "novara_bind_telegram_account", {
        p_telegram_user_id: String(message.from.id),
        p_referral_code: startPayload.toLowerCase()
      });
      if (binding?.ok !== true) {
        return json({ ok: false, error: "NOVARA could not validate this referral invite. Please retry the same invite link." }, 503);
      }
      if (binding.referralStatus === "linked") {
        referralNotice = " Your referral invite has been linked to this new Telegram account.";
      } else if (binding.referralStatus === "existing_account_not_reassigned") {
        referralNotice = " This Telegram account was registered earlier, so its original referral status cannot be changed.";
      } else if (binding.referralStatus === "self_referral_rejected") {
        referralNotice = " Self-referrals are not allowed. You can still open the game.";
      } else if (["invalid_code", "unknown_or_inactive_code"].includes(binding.referralStatus)) {
        referralNotice = " This invite code is invalid or inactive. You can still open the game.";
      }
    } catch {
      return json({ ok: false, error: "NOVARA could not save this referral invite. Please retry the same invite link." }, 503);
    }
  }

  let appUrl;
  try { appUrl = novaraMiniAppUrl(env); }
  catch { return json({ ok: false, error: "NOVARA Mini App URL is not configured." }, 503); }

  // A chat-specific menu button is convenient, while the inline Web App button
  // remains available even if Telegram declines the menu-button update.
  await callTelegramBotApi(env, "setChatMenuButton", {
    chat_id: chat.id,
    menu_button: {
      type: "web_app",
      text: "Play NOVARA",
      web_app: { url: appUrl }
    }
  });

  const sent = await callTelegramBotApi(env, "sendMessage", {
    chat_id: chat.id,
    text: isStart
      ? "Welcome to NOVARA! Tap the button below to open the secure Telegram game." + referralNotice
      : "Open the NOVARA game using the button below.",
    reply_markup: {
      inline_keyboard: [[
        { text: "🎮 Play NOVARA", web_app: { url: appUrl } }
      ]]
    }
  });
  if (!sent.ok || !sent.result) return json({ ok: false, error: "Telegram welcome message could not be sent." }, 502);
  return json({ ok: true });
}

async function handleTelegramWebhook(request, env) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405, { allow: "POST" });
  }
  const botToken = String(env.TELEGRAM_BOT_TOKEN || "");
  if (!botToken) return json({ ok: false, error: "Telegram bot is not configured." }, 503);

  const provided = request.headers.get("x-telegram-bot-api-secret-token") || "";
  const expected = await expectedTelegramWebhookSecret(botToken);
  if (!constantTimeEqual(provided, expected)) {
    return json({ ok: false, error: "Unauthorized webhook request." }, 403);
  }

  const update = await parseJson(request);
  return await handleTelegramUpdate(update, env);
}

async function handleTelegramBootstrap(request, env) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405, { allow: "POST" });
  }
  const setupSecret = String(env.NOVARA_WEBHOOK_SETUP_SECRET || "");
  if (setupSecret.length < 32) {
    return json({ ok: false, error: "Telegram setup is not enabled." }, 503);
  }
  const provided = request.headers.get("x-novara-setup-secret") || "";
  if (!constantTimeEqual(provided, setupSecret)) {
    return json({ ok: false, error: "Unauthorized setup request." }, 403);
  }

  const botToken = String(env.TELEGRAM_BOT_TOKEN || "");
  if (!botToken) return json({ ok: false, error: "Telegram bot is not configured." }, 503);

  let appUrl;
  try { appUrl = novaraMiniAppUrl(env); }
  catch { return json({ ok: false, error: "NOVARA Mini App URL is not configured." }, 503); }

  // Always register the stable Staging hostname, not a one-off Preview deployment URL.
  const webhookUrl = new URL("/api/telegram-webhook", appUrl).toString();

  const botIdentity = await callTelegramBotApi(env, "getMe", {});
  if (!botIdentity.ok || botIdentity.result?.is_bot !== true ||
      String(botIdentity.result?.username || "").toLowerCase() !== "novaratapgamebot") {
    return json({
      ok: false,
      error: "Telegram token did not resolve to @NovaraTapGameBot.",
      telegramError: botIdentity.error || "Telegram returned a different bot identity."
    }, 502);
  }

  const telegramSecret = await expectedTelegramWebhookSecret(botToken);
  const webhookConfigured = await callTelegramBotApi(env, "setWebhook", {
    url: webhookUrl,
    secret_token: telegramSecret,
    allowed_updates: ["message"],
    drop_pending_updates: false
  });
  if (!webhookConfigured.ok || webhookConfigured.result !== true) {
    return json({
      ok: false,
      error: "Telegram webhook could not be configured.",
      telegramError: webhookConfigured.error || "Telegram rejected setWebhook."
    }, 502);
  }

  const menuConfigured = await callTelegramBotApi(env, "setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "Play NOVARA",
      web_app: { url: appUrl }
    }
  });
  if (!menuConfigured.ok || menuConfigured.result !== true) {
    return json({
      ok: false,
      error: "Telegram Mini App menu could not be configured.",
      telegramError: menuConfigured.error || "Telegram rejected setChatMenuButton."
    }, 502);
  }

  const webhookInfo = await callTelegramBotApi(env, "getWebhookInfo", {});
  const info = webhookInfo.ok ? webhookInfo.result : null;
  if (!info || info.url !== webhookUrl ||
      (Array.isArray(info.allowed_updates) && !info.allowed_updates.includes("message"))) {
    return json({
      ok: false,
      error: "Telegram webhook verification failed.",
      telegramError: webhookInfo.error || "Telegram returned a different webhook URL or update list."
    }, 502);
  }

  return json({
    ok: true,
    webhookVerified: true,
    webhookUrl,
    miniAppUrl: appUrl,
    messageUpdatesEnabled: true
  });
}

async function primaryDatabaseReachable(env) {
  const base = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !key) return false;
  try {
    const request = env.FETCH || fetch;
    const response = await request(base + "/rest/v1/rpc/novara_get_player_stats", {
      method: "POST",
      headers: buildSupabaseHeaders(key, {
        "content-type": "application/json",
        "cache-control": "no-store"
      }),
      body: JSON.stringify({ p_telegram_user_id: "1" }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return false;
    const result = await response.json().catch(() => null);
    return result?.ok === true || (result?.ok === false &&
      ["account_review", "account_binding_required"].includes(result.code));
  } catch {
    return false;
  }
}
async function auditDatabaseReachable(env) {
  const base = String(env.SUPABASE_AUDIT_URL || "").replace(/\/$/, "");
  const key = String(env.SUPABASE_AUDIT_SERVICE_ROLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !key) return false;
  try {
    const request = env.FETCH || fetch;
    const response = await request(base + "/rest/v1/novara_security_events?select=id&limit=0", {
      method: "GET",
      headers: buildSupabaseHeaders(key, {
        "cache-control": "no-store"
      }),
      signal: AbortSignal.timeout(5000)
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function auditEvent(env, event) {
  const base = String(env.SUPABASE_AUDIT_URL || "").replace(/\/$/, "");
  const key = String(env.SUPABASE_AUDIT_SERVICE_ROLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !key) {
    console.error("NOVARA audit database is not configured.");
    return false;
  }
  try {
    const request = env.FETCH || fetch;
    const response = await request(base + "/rest/v1/novara_security_events", {
      method: "POST",
      headers: buildSupabaseHeaders(key, {
        "content-type": "application/json",
        "prefer": "return=minimal"
      }),
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      console.error("NOVARA audit insert failed:", response.status);
      return false;
    }
    return true;
  } catch {
    console.error("NOVARA audit database unavailable.");
    return false;
  }
}
async function verifyTurnstileToken(token, env, expectedHostname) {
  const secret = String(env.NOVARA_TURNSTILE_SECRET_KEY || "");
  if (secret.length < 32 || typeof token !== "string" || token.length < 20 || token.length > 2048) {
    return false;
  }
  const form = new URLSearchParams({
    secret,
    response: token,
    idempotency_key: crypto.randomUUID()
  });
  try {
    const request = env.FETCH || fetch;
    const response = await request("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(8000)
    });
    const result = await response.json().catch(() => null);
    return response.ok && result?.success === true &&
      result.action === "novara_game" &&
      result.hostname === expectedHostname;
  } catch {
    return false;
  }
}

async function supabaseRpc(env, functionName, payload) {
  const base = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !key) throw new Error("NOVARA database is not configured.");
  const request = env.FETCH || fetch;
  const response = await request(base + "/rest/v1/rpc/" + functionName, {
    method: "POST",
    headers: buildSupabaseHeaders(key, { "content-type": "application/json", "cache-control": "no-store" }),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("NOVARA database RPC failed:", functionName, response.status);
    throw new Error("NOVARA database request failed.");
  }
  return data;
}
async function enforceInitDataReplayProtection(env, initData, telegram) {
  if (env.NOVARA_INITDATA_REPLAY_REQUIRED !== "true") return;
  const namespace = env.NOVARA_INITDATA_REPLAY_STORE;
  if (!namespace || typeof namespace.idFromName !== "function" || typeof namespace.get !== "function") {
    throw new ReplayProtectionError(503, "initdata_replay_protection_unavailable",
      "NOVARA session replay protection is temporarily unavailable. Please retry.");
  }
  try {
    // The verified Telegram signature hash is independent of query-string ordering.
    const signature = new URLSearchParams(initData).get("hash")?.toLowerCase() || "";
    if (!/^[a-f0-9]{64}$/.test(signature)) throw new Error("Verified Telegram signature hash is missing.");
    const digest = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(signature)));
    const id = namespace.idFromName("telegram-initdata-replay:" + digest.slice(0, 2));
    const stub = namespace.get(id);
    const response = await stub.fetch("https://novara-replay.internal/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ digest, expiresAt: telegram.authDate + TELEGRAM_AUTH_TTL_SECONDS })
    });
    if (response.status === 409) {
      throw new ReplayProtectionError(409, "telegram_initdata_replayed",
        "This Telegram login request has already been used. Reopen NOVARA from Telegram.");
    }
    if (!response.ok) throw new Error("Replay store rejected the verification request.");
    const result = await response.json();
    if (result?.ok !== true || result?.accepted !== true) throw new Error("Replay store did not accept the verification request.");
  } catch (error) {
    if (error instanceof ReplayProtectionError) throw error;
    throw new ReplayProtectionError(503, "initdata_replay_protection_unavailable",
      "NOVARA session replay protection is temporarily unavailable. Please retry.");
  }
}

async function handleSession(request, env) {
  const body = await parseJson(request);
  const telegram = await verifyTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
  await enforceAuthenticatedRateLimits(env, telegram.userId, { session: true });
  await enforceInitDataReplayProtection(env, body.initData, telegram);
  // Use the server-verified Telegram account as the sole identity.
  const referralCode = /^ref_[a-f0-9]{16}$/i.test(telegram.startParam)
    ? telegram.startParam.toLowerCase()
    : null;
  const binding = await supabaseRpc(env, "novara_bind_telegram_account", {
    p_telegram_user_id: telegram.userId,
    p_referral_code: referralCode
  });
  if (!binding?.ok) {
    const audited = await auditEvent(env, { telegram_user_id: Number(telegram.userId), event_code: "telegram_account_binding_rejected", severity: "medium", details: { code: String(binding?.code || "binding_failed").slice(0, 80) } });
    if (!audited) return json({ ok: false, error: "Security audit is temporarily unavailable. Please retry." }, 503);
    const conflict = binding?.code === "account_binding_revoked";
    const message = "This Telegram account cannot be activated. Please contact support if you believe this is an error.";
    return json({ ok: false, error: message, code: binding?.code || "binding_failed" }, conflict ? 409 : 403);
  }
  const audited = await auditEvent(env, { telegram_user_id: Number(telegram.userId), event_code: "telegram_account_bound", severity: "info", details: { existing: binding.existing === true } });
  if (!audited) return json({ ok: false, error: "Security audit is temporarily unavailable. Please retry." }, 503);
  const sessionToken = await createSessionToken(telegram.userId, env.NOVARA_SESSION_SECRET);
  return json({
    ok: true,
    sessionToken,
    expiresIn: SESSION_TTL_SECONDS,
    referralStatus: String(binding.referralStatus || "none")
  });
}
async function sessionFromRequest(request, env) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer\s+([A-Za-z0-9._-]+)$/i)?.[1] || "";
  const session = await verifySessionToken(token, env.NOVARA_SESSION_SECRET);
  await enforceAuthenticatedRateLimits(env, session.userId);
  return session;
}
async function championshipIpDigest(ipAddress, secret) {
  if (typeof ipAddress !== "string" || !ipAddress || ipAddress.length > 64 ||
      typeof secret !== "string" || secret.length < 32) return null;
  return hex(await hmac(new TextEncoder().encode(secret), "NOVARA_CHAMPIONSHIP_IP_V1:" + ipAddress));
}
async function handleChampionshipEligibility(request, env) {
  const session = await sessionFromRequest(request, env);
  const clientIp = request.headers.get("cf-connecting-ip") || "";
  const ipDigest = await championshipIpDigest(clientIp, env.NOVARA_CHAMPIONSHIP_IP_SECRET);
  if (!ipDigest) return json({ ok: true, eligible: false, code: "ip_verification_unavailable" });
  try {
    const claim = await supabaseRpc(env, "novara_championship_claim_ip", {
      p_telegram_user_id: session.userId,
      p_ip_digest: ipDigest
    });
    return json({
      ok: claim?.ok === true,
      eligible: claim?.ok === true && claim?.eligible === true,
      code: String(claim?.code || "ip_verification_unavailable").slice(0, 64)
    }, claim?.ok === true ? 200 : 403);
  } catch {
    return json({ ok: true, eligible: false, code: "ip_verification_unavailable" });
  }
}

const handleFarmingRoute = createFarmingRouter({ json, parseJson, supabaseRpc, sessionFromRequest });

async function addSharedWalletBalanceAdjustments(env, userId, stats) {
  if (!stats || typeof stats !== "object" || stats.tokenBalance === undefined) return stats;
  const adjustment = await supabaseRpc(env, "novara_farm_wallet_adjustment", {
    p_telegram_user_id: userId
  });
  const balance = Number(stats.tokenBalance || 0) + Number(adjustment || 0);
  stats.tokenBalance = balance;
  stats.points = balance;
  return stats;
}
async function handleMe(request, env) {
  const session = await sessionFromRequest(request, env);
  const result = await supabaseRpc(env, "novara_get_player_stats", {
    p_telegram_user_id: session.userId
  });
  if (!result?.ok) return json({ ok: false, error: "Telegram account is not active or bound." }, 403);
  return json(await addSharedWalletBalanceAdjustments(env, session.userId, result));
}
async function handlePlayerProfile(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (typeof body.playerName !== "string" || body.playerName.length > 100 ||
      !Number.isSafeInteger(body.ageYears) || body.ageYears < 1 || body.ageYears > 120 ||
      typeof body.adultAttested !== "boolean") {
    return json({ ok: false, code: "invalid_profile", error: "Enter a valid player name, age and adult confirmation." }, 400);
  }
  const result = await supabaseRpc(env, "novara_save_player_profile", {
    p_telegram_user_id: session.userId,
    p_player_name: body.playerName,
    p_age_years: body.ageYears,
    p_adult_attested: body.adultAttested
  });
  if (!result?.ok) {
    const status = result?.code === "age_restriction" ? 403 : 400;
    return json(result || { ok: false, code: "profile_rejected" }, status);
  }
  return json(result);
}
const AVATAR_APPEARANCE_KEYS = [
  "schemaVersion",
  "faceWidth",
  "jaw",
  "eyeScale",
  "eyeSpacing",
  "eyeShape",
  "browShape",
  "nose",
  "noseWidth",
  "mouthWidth",
  "lipFullness",
  "earSize",
  "bodyHeight",
  "bodyBuild",
  "shoulderWidth",
  "torsoLength",
  "legLength",
  "skin",
  "hair",
  "hairStyle",
  "browStyle",
  "facialHair",
  "outfitStyle",
  "outfitColor",
  "accessory"
];
function sanitizePlayerAvatarAppearance(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== AVATAR_APPEARANCE_KEYS.length ||
      !AVATAR_APPEARANCE_KEYS.every(key => Object.hasOwn(value, key)) ||
      keys.some(key => !AVATAR_APPEARANCE_KEYS.includes(key)) ||
      value.schemaVersion !== 2) return null;
  for (const key of ["faceWidth","jaw","eyeScale","eyeSpacing","eyeShape","browShape","nose","noseWidth","mouthWidth","lipFullness","earSize","bodyHeight","bodyBuild","shoulderWidth","torsoLength","legLength"]) {
    if (!Number.isSafeInteger(value[key]) || value[key] < 0 || value[key] > 100) return null;
  }
  if (!["#f0c7a4","#dba47d","#b97855","#87543f","#633d32"].includes(value.skin) ||
      !["#211b19","#493027","#795039","#b28a54","#d5c5a1"].includes(value.hair) ||
      !["short","long","curly","braided","bun"].includes(value.hairStyle) ||
      !["soft","straight","arched","thick"].includes(value.browStyle) ||
      !["none","stubble","beard"].includes(value.facialHair) ||
      !["traveler","guard","royal"].includes(value.outfitStyle) ||
      !["#355c78","#3f6b4f","#8b4b36","#6d4c8d","#b08a45","#343b48"].includes(value.outfitColor) ||
      !["none","scarf","cape","shoulder-guard"].includes(value.accessory)) return null;
  return Object.fromEntries(AVATAR_APPEARANCE_KEYS.map(key => [key, value[key]]));
}
async function handlePlayerAvatar(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof body.action !== "string") {
    return json({ ok: false, code: "invalid_avatar_request" }, 400);
  }
  const allowedKeys = body.action === "save"
    ? ["action", "appearance", "expectedVersion"]
    : body.action === "reset" ? ["action", "expectedVersion"] : ["action"];
  if (Object.keys(body).some(key => !allowedKeys.includes(key))) {
    return json({ ok: false, code: "invalid_avatar_request" }, 400);
  }
  if (body.action === "get") {
    const result = await supabaseRpc(env, "novara_player_avatar_get", {
      p_telegram_user_id: session.userId
    });
    return json(result, result?.ok ? 200 : 403, { "cache-control": "no-store" });
  }
  if ((body.action === "save" || body.action === "reset") &&
      (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0)) {
    return json({ ok: false, code: "invalid_avatar_version" }, 400, { "cache-control": "no-store" });
  }
  if (body.action === "save") {
    const appearance = sanitizePlayerAvatarAppearance(body.appearance);
    if (!appearance) return json({ ok: false, code: "invalid_avatar_appearance" }, 400, { "cache-control": "no-store" });
    const result = await supabaseRpc(env, "novara_player_avatar_save", {
      p_telegram_user_id: session.userId,
      p_appearance: appearance,
      p_expected_version: body.expectedVersion
    });
    const status = result?.ok ? 200 : result?.code === "avatar_version_conflict" ? 409 : 400;
    return json(result, status, { "cache-control": "no-store" });
  }
  if (body.action === "reset") {
    const result = await supabaseRpc(env, "novara_player_avatar_reset", {
      p_telegram_user_id: session.userId,
      p_expected_version: body.expectedVersion
    });
    const status = result?.ok ? 200 : result?.code === "avatar_version_conflict" ? 409 : 400;
    return json(result, status, { "cache-control": "no-store" });
  }
  return json({ ok: false, code: "invalid_avatar_action" }, 400, { "cache-control": "no-store" });
}

async function handleApplyReferralCode(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (typeof body.referralCode !== "string" || body.referralCode.length > 24) {
    return json({ ok: false, code: "invalid_referral_code", error: "Enter a valid NOVARA referral code." }, 400);
  }
  const result = await supabaseRpc(env, "novara_apply_referral_code", {
    p_telegram_user_id: session.userId,
    p_referral_code: body.referralCode
  });
  return json(result || { ok: false, code: "referral_request_failed" }, result?.ok ? 200 : 400);
}

async function handleMining(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const claimId = typeof body.claimId === "string" ? body.claimId : body.tapId;
  if (typeof claimId !== "string" || !/^[0-9a-f-]{36}$/i.test(claimId)) {
    return json({ ok: false, error: "A valid mining claim ID is required." }, 400);
  }
  const result = await supabaseRpc(env, "novara_claim_mining", {
    p_telegram_user_id: session.userId,
    p_claim_id: claimId
  });
  if (result?.code === "daily_limit") {
    await auditEvent(env, {
      telegram_user_id: Number(session.userId),
      event_code: "daily_limit_reached",
      severity: "low",
      details: { dailyMiningCount: Number(result.dailyMiningCount || result.todayPoints || 0) }
    });
  }
  if (result?.tokenBalance !== undefined) {
    await addSharedWalletBalanceAdjustments(env, session.userId, result);
  }
  const expectedGameplayState = ["cooldown", "daily_limit", "challenge_required", "pool_exhausted"].includes(result?.code);
  return json(result, result?.ok || expectedGameplayState ? 200 : 403);
}
async function handleHealth(request, env) {
  const cache = env.NOVARA_HEALTH_CACHE || globalThis.caches?.default;
  const cacheKey = new Request(new URL("/__novara_internal_health_cache__", request.url).toString(), { method: "GET" });
  if (cache && typeof cache.match === "function" && typeof cache.put === "function") {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) return securityHeaders(cached);
    } catch {
      // Health remains available if the optional edge cache is unavailable.
    }
  }
  const [primaryReachable, auditReachable] = await Promise.all([
    primaryDatabaseReachable(env),
    auditDatabaseReachable(env)
  ]);
  const payload = {
    ok: true,
    configured: configured(env),
    auditConfigured: Boolean(env.SUPABASE_AUDIT_SERVICE_ROLE_KEY && String(env.SUPABASE_AUDIT_URL || "").startsWith("https://") && String(env.SUPABASE_AUDIT_URL || "").endsWith(".supabase.co")),
    primaryReachable,
    auditReachable,
    turnstileConfigured: Boolean(env.NOVARA_TURNSTILE_SITE_KEY && String(env.NOVARA_TURNSTILE_SECRET_KEY || "").length >= 32),
    product: "NOVARA Telegram Mini Game"
  };
  const response = json(payload, 200, { "cache-control": "public, max-age=15, stale-while-revalidate=15" });
  if (cache && typeof cache.put === "function") {
    try { await cache.put(cacheKey, response.clone()); }
    catch { /* Optional cache failure must not make health unavailable. */ }
  }
  return response;
}

async function handlePublicStats(request, env) {
  const cache = env.NOVARA_PUBLIC_STATS_CACHE || globalThis.caches?.default;
  const origin = new URL(request.url).origin;
  const freshKey = new Request(new URL("/__novara_internal_public_stats_cache__", origin).toString(), { method: "GET" });
  const staleKey = new Request(new URL("/__novara_internal_public_stats_stale_cache__", origin).toString(), { method: "GET" });
  let staleResponse = null;

  if (cache && typeof cache.match === "function" && typeof cache.put === "function") {
    try {
      const cached = await cache.match(freshKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set("x-novara-cache-status", "hit");
        return securityHeaders(new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers
        }));
      }
    } catch {
      // A cache outage must never prevent the live database fallback.
    }
    try {
      const candidate = await cache.match(staleKey);
      const generatedAt = Number(candidate?.headers.get("x-novara-cache-generated-at"));
      if (candidate && candidate.status === 200 && Number.isFinite(generatedAt) &&
          Date.now() - generatedAt >= 0 && Date.now() - generatedAt <= 300_000) {
        staleResponse = candidate;
      }
    } catch {
      // Stale data is optional; continue with the live database request.
    }
  }

  let result;
  try {
    result = await supabaseRpc(env, "novara_get_public_tokenomics", {});
  } catch {
    result = null;
  }
  if (!result?.ok) {
    if (staleResponse) {
      const headers = new Headers(staleResponse.headers);
      headers.set("cache-control", "public, max-age=10, stale-while-revalidate=30");
      headers.set("x-novara-cache-status", "stale-fallback");
      return securityHeaders(new Response(staleResponse.body, {
        status: 200,
        headers
      }));
    }
    return json({ ok: false, error: "Public NOVARA statistics are temporarily unavailable." }, 503);
  }

  const generatedAt = String(Date.now());
  const response = json(result, 200, {
    "cache-control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
    "x-novara-cache-generated-at": generatedAt,
    "x-novara-cache-status": "miss"
  });

  if (cache && typeof cache.put === "function") {
    const makeCacheCopy = (maxAge) => {
      const headers = new Headers(response.headers);
      headers.set("cache-control", "public, max-age=" + maxAge);
      return new Response(response.clone().body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    };
    try { await cache.put(freshKey, makeCacheCopy(60)); }
    catch { /* Cache writes are best-effort; the live response remains valid. */ }
    try { await cache.put(staleKey, makeCacheCopy(300)); }
    catch { /* Stale fallback is optional when the cache is unavailable. */ }
  }
  return response;
}

async function handleChallengeSolve(request, env, hostname) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (typeof body.challengeId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.challengeId) ||
      typeof body.token !== "string" || body.token.length < 20 || body.token.length > 2048) {
    return json({ ok: false, error: "Security verification is invalid." }, 400);
  }
  const verified = await verifyTurnstileToken(body.token, env, hostname);
  if (!verified) {
    await auditEvent(env, {
      telegram_user_id: Number(session.userId),
      event_code: "turnstile_verification_rejected",
      severity: "medium",
      details: { reason: "invalid_expired_replayed_or_wrong_hostname_token" }
    });
    return json({ ok: false, error: "Cloudflare security verification failed. Please try again." }, 403);
  }
  const result = await supabaseRpc(env, "novara_solve_challenge", {
    p_telegram_user_id: session.userId,
    p_challenge_id: body.challengeId, p_choice: "TURNSTILE_VERIFIED"
  });
  return json(result, result?.ok || result?.code === "challenge_expired" ? 200 : 403);
}
function securityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("cross-origin-resource-policy", "same-origin");
  headers.set("referrer-policy", "no-referrer");
  headers.set("permissions-policy", "camera=(self), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  headers.set("content-security-policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://telegram.org https://challenges.cloudflare.com https://libtl.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://challenges.cloudflare.com https://libtl.com; frame-src https://challenges.cloudflare.com https://libtl.com; form-action 'self'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests; frame-ancestors https://web.telegram.org https://*.telegram.org");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/telegram-webhook" || url.pathname === "/telegram/webhook") {
      try {
        return await handleTelegramWebhook(request, env);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Webhook request failed.";
        const status = /content-type|JSON|too large|duplicate/i.test(message) ? 400 : 500;
        return json({ ok: false, error: status === 400 ? message : "Telegram webhook could not be processed." }, status);
      }
    }
    if (url.pathname === "/api/telegram-bootstrap") {
      try {
        return await handleTelegramBootstrap(request, env);
      } catch {
        return json({ ok: false, error: "Telegram setup could not be completed." }, 500);
      }
    }
    if (url.pathname.startsWith("/api/") || url.pathname === "/health") {
      if (request.method === "OPTIONS") return securityHeaders(new Response(null, { status: 204, headers: { "allow": "POST, GET, OPTIONS", "cache-control": "no-store" } }));
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) {
        return json({ ok: false, error: "Cross-origin requests are not allowed." }, 403);
      }
      try {
        if ((url.pathname === "/api/health" || url.pathname === "/health") && request.method === "GET") {
          return await handleHealth(request, env);
        }
        if (url.pathname === "/api/config" && request.method === "GET") {
          const siteKey = String(env.NOVARA_TURNSTILE_SITE_KEY || "");
          if (!siteKey) return json({ ok: false, error: "Security verification is not configured." }, 503);
          return json({ ok: true, turnstileSiteKey: siteKey });
        }
        if (!configured(env)) return json({ ok: false, error: "NOVARA backend secrets are not configured." }, 503);
        if (url.pathname === "/api/public-stats" && request.method === "GET") return await handlePublicStats(request, env);
        if (url.pathname === "/api/session" && request.method === "POST") return await handleSession(request, env);
        if (url.pathname === "/api/me" && request.method === "POST") return await handleMe(request, env);
        if (url.pathname === "/api/profile" && request.method === "POST") return await handlePlayerProfile(request, env);
        if (url.pathname === "/api/player/avatar" && request.method === "POST") return await handlePlayerAvatar(request, env);
        if (url.pathname === "/api/referral/apply" && request.method === "POST") return await handleApplyReferralCode(request, env);
        if ((url.pathname === "/api/mine" || url.pathname === "/api/tap") && request.method === "POST") return await handleMining(request, env);
        if (url.pathname === "/api/challenge/solve" && request.method === "POST") return await handleChallengeSolve(request, env, url.hostname);
        if (url.pathname === "/api/championship/eligibility" && request.method === "POST") return await handleChampionshipEligibility(request, env);
        if (url.pathname.startsWith("/api/farming/")) {
          if (request.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405, { allow: "POST" });
          return await handleFarmingRoute(request, url.pathname, env);
        }
        return json({ ok: false, error: "Not found." }, 404);
      } catch (error) {
        if (error instanceof RateLimitEnforcementError) {
          const headers = error.status === 429 ? { "retry-after": "60" } : {};
          return json({ ok: false, code: error.code, error: error.message }, error.status, headers);
        }
        if (error instanceof ReplayProtectionError) {
          return json({ ok: false, code: error.code, error: error.message }, error.status);
        }
        const message = error instanceof Error ? error.message : "Request failed.";
        const status = /expired|signature|telegram session|session token.*invalid/i.test(message) ? 401
          : /database|not configured|could not be reached/i.test(message) ? 503 : 400;
        return json({ ok: false, error: message }, status);
      }
    }
    const asset = await env.ASSETS.fetch(request);
    return securityHeaders(asset);
  }
};
export { buildSupabaseHeaders, createSessionToken, verifySessionToken, verifyTurnstileToken };
