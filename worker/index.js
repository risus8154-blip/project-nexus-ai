const MAX_BODY_BYTES = 8 * 1024;
const TELEGRAM_AUTH_TTL_SECONDS = 300;
const MAX_FUTURE_SKEW_SECONDS = 30;
const SESSION_TTL_SECONDS = 600;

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
  let response;
  try {
    response = await request(base + "/rest/v1/rpc/" + functionName, {
      method: "POST",
      headers: buildSupabaseHeaders(key, { "content-type": "application/json", "cache-control": "no-store" }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    // Network/timeout exceptions may contain infrastructure details. Log only
    // the RPC name and return the same safe database failure used for HTTP errors.
    console.error("NOVARA database RPC request failed:", functionName);
    throw new Error("NOVARA database request failed.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // PostgREST exposes PostgreSQL exception metadata in its error envelope.
    // Translate only the known action UUID collision; never forward DB details.
    if (data?.code === "P0001" && data?.message === "action_id_conflict") {
      const error = new Error("NOVARA_ACTION_ID_CONFLICT");
      error.code = "action_id_conflict";
      throw error;
    }
    console.error("NOVARA database RPC failed:", functionName, response.status);
    throw new Error("NOVARA database request failed.");
  }
  return data;
}
async function handleSession(request, env) {
  const body = await parseJson(request);
  const telegram = await verifyTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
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
  return verifySessionToken(token, env.NOVARA_SESSION_SECRET);
}
function isUuid(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function farmingRpcErrorStatus(result) {
  const code = String(result?.code || "");
  if (/^invalid_/.test(code)) return 400;
  if (["player_not_eligible", "account_review", "account_binding_required", "account_binding_revoked", "age_restriction", "profile_required"].includes(code)) return 403;
  if (/(^|_)(not_found|expired)$/.test(code) || ["farm_not_found", "fruit_patch_not_found", "fishing_cast_not_found", "listing_not_found", "animal_not_found", "delivery_not_found"].includes(code)) return 404;
  if (["cooldown", "breeding_cooldown", "daily_limit", "daily_gather_limit", "field_action_daily_limit", "field_action_rate_limited", "daily_sale_limit_reached", "xp_daily_cap_reached"].includes(code)) return 429;
  if (["daily_reward_not_configured", "daily_sale_cap_not_configured", "land_economy_not_configured", "fruit_timing_not_configured", "shop_token_pool_unavailable"].includes(code)) return 503;
  // Remaining well-formed RPC rejections represent a current game-state or
  // resource conflict (e.g. insufficient tokens, locked crop, sold listing).
  return 409;
}
function farmingRpcErrorResponse(result) {
  return json(result, farmingRpcErrorStatus(result));
}
function farmingStateSubRpcFailure(result, fallbackCode) {
  const code = String(result?.code || "");
  // These state RPCs can legitimately reject a player or report a missing farm.
  // Preserve those client-actionable statuses; hide all other RPC failures behind 503.
  if (["player_not_eligible", "farm_not_found"].includes(code)) {
    return { ok: false, status: farmingRpcErrorStatus(result), body: result };
  }
  return { ok: false, status: 503, body: { ok: false, code: fallbackCode } };
}
async function farmingStateForUser(env, userId) {
  const result = await supabaseRpc(env, "novara_farm_get_state", { p_telegram_user_id: userId });
  if (!result?.ok) return { ok: false, status: farmingRpcErrorStatus(result), body: result };
  const progression = await supabaseRpc(env, "novara_farm_get_progression", { p_telegram_user_id: userId });
  if (!progression?.ok) return farmingStateSubRpcFailure(progression, "farming_progression_unavailable");
  const dailyBoard = await supabaseRpc(env, "novara_farm_get_daily_board", { p_telegram_user_id: userId });
  if (!dailyBoard?.ok) return farmingStateSubRpcFailure(dailyBoard, "farming_daily_board_unavailable");
  const workshop = await supabaseRpc(env, "novara_farm_get_workshop_state", { p_telegram_user_id: userId });
  if (!workshop?.ok) return farmingStateSubRpcFailure(workshop, "farming_workshop_unavailable");
  const animals = await supabaseRpc(env, "novara_farm_get_animal_state", { p_telegram_user_id: userId });
  if (!animals?.ok) return farmingStateSubRpcFailure(animals, "farming_animals_unavailable");
  return { ok: true, body: { ...result, ...progression, ...dailyBoard, gathering: workshop.gathering, animals: animals.animals, maxAnimals: animals.maxAnimals, barnLevel: animals.barnLevel, animalBuildings: animals.buildings } };
}
async function farmingActionResponse(env, userId, result, resultKey = "actionResult") {
  // The mutation RPC has committed before this read begins. A refresh failure
  // must not turn a successful spend/claim into an HTTP error that invites retry.
  try {
    const state = await farmingStateForUser(env, userId);
    if (state?.ok) return json({ ...state.body, [resultKey]: result }, 200);
  } catch {
    // Preserve the committed mutation result; the client can refresh state later.
  }
  return json({ ok: true, [resultKey]: result, stateRefreshPending: true }, 200);
}
async function handleFarmingState(request, env) {
  const session = await sessionFromRequest(request, env);
  const state = await farmingStateForUser(env, session.userId);
  return json(state.body, state.ok ? 200 : state.status);
}
async function handleFarmingDeliveryClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!Number.isSafeInteger(body.orderNo) || body.orderNo < 1 || body.orderNo > 6 || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_delivery_claim" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_claim_delivery", {
    p_telegram_user_id: session.userId, p_order_no: body.orderNo, p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingChoreClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!["plant", "water", "harvest"].includes(body.choreId) || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_chore_claim" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_claim_chore", {
    p_telegram_user_id: session.userId, p_chore_id: body.choreId, p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingDailyTokenRewardClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!isUuid(body.actionId)) return json({ ok: false, code: "invalid_daily_reward_claim" }, 400);
  const result = await supabaseRpc(env, "novara_farm_claim_daily_token_reward", {
    p_telegram_user_id: session.userId, p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingUpgrade(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!isUuid(body.actionId)) return json({ ok: false, code: "invalid_upgrade_request" }, 400);
  const result = await supabaseRpc(env, "novara_farm_upgrade_land", {
    p_telegram_user_id: session.userId,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingAction(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_seed", "plant", "water", "harvest"];
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "buy_seed" && (!Number.isSafeInteger(body.plotIndex) || body.plotIndex < 0 || body.plotIndex > 15)) ||
      (body.action === "buy_seed" || body.action === "plant") && !crops.includes(body.cropId)) {
    return json({ ok: false, code: "invalid_farming_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_plot_index: Number.isSafeInteger(body.plotIndex) ? body.plotIndex : null,
    p_crop_id: typeof body.cropId === "string" ? body.cropId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingFruitAction(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_seed", "plant", "water", "harvest"];
  const fruits = ["tomato", "lemon", "blueberry", "orange", "apple", "banana"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "buy_seed" && (!Number.isSafeInteger(body.plotIndex) || body.plotIndex < 0 || body.plotIndex > 3)) ||
      (body.action === "buy_seed" || body.action === "plant") && !fruits.includes(body.cropId)) {
    return json({ ok: false, code: "invalid_fruit_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_fruit_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_plot_index: Number.isSafeInteger(body.plotIndex) ? body.plotIndex : null,
    p_crop_id: typeof body.cropId === "string" ? body.cropId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingWorkshop(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_tool", "repair", "gather", "craft"];
  const allowed = {
    buy_tool: ["axe", "pickaxe", "sickle"],
    repair: ["axe", "pickaxe", "sickle"],
    gather: ["wood", "stone", "fiber"],
    craft: ["plank", "stone_brick", "rope", "sturdy_crate"]
  };
  const quantity = body.action === "craft" ? body.quantity : 1;
  if (!actions.includes(body.action) || !allowed[body.action].includes(body.itemId) ||
      !isUuid(body.actionId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    return json({ ok: false, code: "invalid_workshop_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_workshop_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_item_id: body.itemId,
    p_quantity: quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingFishing(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const habitats = ["pond", "river", "woodland-water"];
  if (body.action === "state") {
    const state = await supabaseRpc(env, "novara_farm_get_fishing_state", {
      p_telegram_user_id: session.userId
    });
    return json(state, state?.ok ? 200 : farmingRpcErrorStatus(state));
  }
  const actions = ["buy_rod", "repair_rod", "buy_bait", "cast", "reel"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action === "buy_bait" && (!Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 20)) ||
      (body.action === "cast" && !habitats.includes(body.habitat)) ||
      (body.action === "reel" && !isUuid(body.castId))) {
    return json({ ok: false, code: "invalid_fishing_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_fishing_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_habitat: typeof body.habitat === "string" ? body.habitat : null,
    p_quantity: Number.isSafeInteger(body.quantity) ? body.quantity : null,
    p_cast_id: typeof body.castId === "string" ? body.castId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  let state = null;
  try {
    state = await supabaseRpc(env, "novara_farm_get_fishing_state", {
      p_telegram_user_id: session.userId
    });
  } catch {
    // The action RPC has already committed. Never report a committed purchase
    // as failed merely because the follow-up state read is temporarily down.
  }
  if (state?.ok) return json({ ...state, actionResult: result }, 200);
  return json({ ok: true, actionResult: result, stateRefreshPending: true }, 200);
}
async function handleFarmingCook(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!["vegetable_stew", "fruit_salad", "farmhouse_omelette"].includes(body.recipeId) ||
      !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 5 ||
      !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_cooking_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_cook", {
    p_telegram_user_id: session.userId,
    p_recipe_id: body.recipeId,
    p_quantity: body.quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  let state = null;
  try {
    state = await farmingStateForUser(env, session.userId);
  } catch {
    // Cooking has already committed. A temporary state refresh failure must
    // never make the client retry a successful ingredient-consuming action.
  }
  if (state?.ok) return json({ ...state.body, cookingResult: result }, 200);
  return json({ ok: true, cookingResult: result, stateRefreshPending: true }, 200);
}
async function handleFarmingAnimals(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy", "feed", "collect", "breed", "upgrade_barn", "treat", "produce_feed", "upgrade_building"];
  const animalTypes = ["chicken", "cow", "sheep"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action === "buy" && !animalTypes.includes(body.animalType)) ||
      (["feed", "collect", "treat"].includes(body.action) && (!isUuid(body.animalId) || !animalTypes.includes(body.animalType))) ||
      (body.action === "breed" && (!isUuid(body.motherId) || !isUuid(body.fatherId))) ||
      (body.action === "produce_feed" && (!Number.isSafeInteger(body.batches) || body.batches<1 || body.batches>20)) ||
      (body.action === "upgrade_building" && !["feed_mill","vet_clinic","poultry_coop","dairy_shed","wool_loft"].includes(body.buildingId)) ) {
    return json({ ok: false, code: "invalid_animal_action" }, 400);
  }
  let result;
  if (body.action === "breed") {
    result = await supabaseRpc(env, "novara_farm_breed_animals", {
      p_telegram_user_id: session.userId, p_mother_id: body.motherId,
      p_father_id: body.fatherId, p_action_id: body.actionId
    });
  } else if (body.action === "produce_feed") {
    result = await supabaseRpc(env, "novara_farm_produce_animal_feed", {
      p_telegram_user_id: session.userId, p_batches: body.batches, p_action_id: body.actionId
    });
  } else if (body.action === "upgrade_building") {
    result = await supabaseRpc(env, "novara_farm_upgrade_building", {
      p_telegram_user_id: session.userId, p_building_id: body.buildingId, p_action_id: body.actionId
    });
  } else if (body.action === "upgrade_barn") {
    result = await supabaseRpc(env, "novara_farm_upgrade_barn", {
      p_telegram_user_id: session.userId, p_action_id: body.actionId
    });
  } else {
    result = await supabaseRpc(env, "novara_farm_animal_action", {
      p_telegram_user_id: session.userId, p_action: body.action,
      p_animal_type: body.animalType, p_animal_id: body.animalId || null,
      p_action_id: body.actionId
    });
  }
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingMarket(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["list", "buy", "cancel"];
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley","tomato","lemon","blueberry","orange","apple","banana","wood","stone","fiber","plank","stone_brick","rope","sturdy_crate","egg","milk","wool","animal_feed","silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "list" && !isUuid(body.listingId)) ||
      (body.action === "list" && (!crops.includes(body.itemId) ||
        !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 10000 ||
        typeof body.priceEach !== "number" || !Number.isFinite(body.priceEach) || body.priceEach <= 0 || body.priceEach > 1000000000))) {
    return json({ ok: false, code: "invalid_market_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_market_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_action_id: body.actionId,
    p_listing_id: body.listingId || null,
    p_item_id: body.itemId || null,
    p_quantity: body.quantity || null,
    p_price_each: body.priceEach || null
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingSell(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley","tomato","lemon","blueberry","orange","apple","banana"];
  if (!crops.includes(body.itemId) || !Number.isSafeInteger(body.quantity) ||
      body.quantity < 1 || body.quantity > 10000 || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_farming_sale" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_sell_crop", {
    p_telegram_user_id: session.userId,
    p_item_id: body.itemId,
    p_quantity: body.quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return farmingRpcErrorResponse(result);
  return await farmingActionResponse(env, session.userId, result, "sale");
}

async function addWalletBalanceAdjustments(env, userId, stats) {
  if (!stats || typeof stats !== "object" || stats.tokenBalance === undefined) return stats;
  // The Farming RPC returns the Farming ledger delta PLUS the neutral wallet
  // adjustment. Never add the neutral RPC separately in Farming-enabled mode.
  const farmingWalletEnabled = env.NOVARA_FARMING_WALLET_ENABLED === "true";
  const rpcName = farmingWalletEnabled
    ? "novara_farm_wallet_adjustment"
    : "novara_wallet_balance_adjustment";
  const adjustment = await supabaseRpc(env, rpcName, {
    p_telegram_user_id: userId
  });
  const delta = Number(adjustment ?? 0);
  const baseBalance = Number(stats.tokenBalance);
  if (!Number.isFinite(delta) || !Number.isFinite(baseBalance)) {
    throw new Error("NOVARA wallet balance is invalid.");
  }
  const balance = baseBalance + delta;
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
  return json(await addWalletBalanceAdjustments(env, session.userId, result));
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
    const code = String(result?.code || "");
    const status = ["age_restriction", "account_review", "account_binding_required"].includes(code) ? 403
      : /^invalid_/.test(code) ? 400 : 409;
    return json(result || { ok: false, code: "profile_rejected" }, status);
  }
  return json(result);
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
  const code = String(result?.code || "");
  const status = result?.ok ? 200
    : /^invalid_/.test(code) ? 400
    : ["account_review", "profile_required", "account_binding_required"].includes(code) ? 403
    : code === "unknown_or_inactive_code" ? 404 : 409;
  return json(result || { ok: false, code: "referral_request_failed" }, status);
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
    await addWalletBalanceAdjustments(env, session.userId, result);
  }
  const code = String(result?.code || "");
  const expectedGameplayState = ["cooldown", "daily_limit", "challenge_required", "pool_exhausted"].includes(code);
  const status = result?.ok || expectedGameplayState ? 200
    : /^invalid_/.test(code) ? 400
    : ["account_review", "account_binding_required", "profile_required"].includes(code) ? 403 : 409;
  return json(result, status);
}
async function handlePublicStats(env) {
  const result = await supabaseRpc(env, "novara_get_public_tokenomics", {});
  if (!result?.ok) return json({ ok: false, error: "Public NOVARA statistics are temporarily unavailable." }, 503);
  return json(result, 200, { "cache-control": "public, max-age=60, stale-while-revalidate=60" });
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
  const code = String(result?.code || "");
  const status = result?.ok || code === "challenge_expired" ? 200
    : /^invalid_/.test(code) ? 400
    : ["account_review", "account_binding_required", "profile_required"].includes(code) ? 403 : 409;
  return json(result, status);
}
function securityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("cross-origin-resource-policy", "same-origin");
  headers.set("referrer-policy", "no-referrer");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  headers.set("content-security-policy", "default-src 'self'; script-src 'self' https://telegram.org https://challenges.cloudflare.com https://libtl.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com https://libtl.com; frame-src https://challenges.cloudflare.com https://libtl.com; form-action 'self'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests; frame-ancestors https://web.telegram.org https://*.telegram.org");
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
          const [primaryReachable, auditReachable] = await Promise.all([
            primaryDatabaseReachable(env),
            auditDatabaseReachable(env)
          ]);
          return json({
            ok: true,
            configured: configured(env),
            auditConfigured: Boolean(env.SUPABASE_AUDIT_SERVICE_ROLE_KEY && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(env.SUPABASE_AUDIT_URL || ""))),
            primaryReachable,
            auditReachable,
            turnstileConfigured: Boolean(env.NOVARA_TURNSTILE_SITE_KEY && String(env.NOVARA_TURNSTILE_SECRET_KEY || "").length >= 32),
            product: "NOVARA Telegram Mini Game"
          });
        }
        if (url.pathname === "/api/config" && request.method === "GET") {
          const siteKey = String(env.NOVARA_TURNSTILE_SITE_KEY || "");
          if (!siteKey) return json({ ok: false, error: "Security verification is not configured." }, 503);
          return json({ ok: true, turnstileSiteKey: siteKey });
        }
        if (!configured(env)) return json({ ok: false, error: "NOVARA backend secrets are not configured." }, 503);
        if (url.pathname === "/api/public-stats" && request.method === "GET") return await handlePublicStats(env);
        if (url.pathname === "/api/session" && request.method === "POST") return await handleSession(request, env);
        if (url.pathname === "/api/me" && request.method === "POST") return await handleMe(request, env);
        if (url.pathname === "/api/profile" && request.method === "POST") return await handlePlayerProfile(request, env);
        if (url.pathname === "/api/referral/apply" && request.method === "POST") return await handleApplyReferralCode(request, env);
        if ((url.pathname === "/api/mine" || url.pathname === "/api/tap") && request.method === "POST") return await handleMining(request, env);
        // Farming mutations share the verified Telegram session and fail closed when their RPC contract is absent.
        if (url.pathname === "/api/farming/state" && request.method === "POST") return await handleFarmingState(request, env);
        if (url.pathname === "/api/farming/upgrade" && request.method === "POST") return await handleFarmingUpgrade(request, env);
        if (url.pathname === "/api/farming/action" && request.method === "POST") return await handleFarmingAction(request, env);
        if (url.pathname === "/api/farming/fruit-action" && request.method === "POST") return await handleFarmingFruitAction(request, env);
        if (url.pathname === "/api/farming/workshop" && request.method === "POST") return await handleFarmingWorkshop(request, env);
        if (url.pathname === "/api/farming/fishing" && request.method === "POST") return await handleFarmingFishing(request, env);
        if (url.pathname === "/api/farming/cook" && request.method === "POST") return await handleFarmingCook(request, env);
        if (url.pathname === "/api/farming/animals" && request.method === "POST") return await handleFarmingAnimals(request, env);
        if (url.pathname === "/api/farming/market" && request.method === "POST") return await handleFarmingMarket(request, env);
        if (url.pathname === "/api/farming/sell" && request.method === "POST") return await handleFarmingSell(request, env);
        if (url.pathname === "/api/farming/delivery/claim" && request.method === "POST") return await handleFarmingDeliveryClaim(request, env);
        if (url.pathname === "/api/farming/chore/claim" && request.method === "POST") return await handleFarmingChoreClaim(request, env);
        if (url.pathname === "/api/farming/daily-reward/claim" && request.method === "POST") return await handleFarmingDailyTokenRewardClaim(request, env);
        if (url.pathname === "/api/challenge/solve" && request.method === "POST") return await handleChallengeSolve(request, env, url.hostname);
        return json({ ok: false, error: "Not found." }, 404);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed.";
        if (error?.code === "action_id_conflict" || message === "NOVARA_ACTION_ID_CONFLICT") {
          return json({
            ok: false,
            code: "action_id_conflict",
            error: "This action ID was already used. Refresh the game and try again."
          }, 409);
        }
        const status = /expired|signature|telegram session|session token.*invalid/i.test(message) ? 401
          : /database|not configured|could not be reached/i.test(message) ? 503 : 400;
        const safeMessage = status === 503 ? "NOVARA database request failed. Please retry." : message;
        return json({ ok: false, error: safeMessage }, status);
      }
    }
    const asset = await env.ASSETS.fetch(request);
    return securityHeaders(asset);
  }
};
export { buildSupabaseHeaders, createSessionToken, verifySessionToken, verifyTurnstileToken };
