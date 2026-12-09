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
async function sha256(value) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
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
  return { userId: String(user.id), authDate };
}

async function createSessionToken(userId, deviceHash, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret || secret.length < 32) throw new Error("NOVARA session signing secret is not configured.");
  if (!/^[a-f0-9]{64}$/i.test(deviceHash)) throw new Error("Device binding is invalid.");
  const payload = { sub: String(userId), device: deviceHash, iat: nowSeconds, exp: nowSeconds + SESSION_TTL_SECONDS, nonce: crypto.randomUUID() };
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
      !Number.isSafeInteger(Number(payload.sub)) || !/^[a-f0-9]{64}$/i.test(payload.device || "") ||
      !Number.isSafeInteger(payload.exp) || !Number.isSafeInteger(payload.iat) ||
      payload.iat <= 0 || payload.exp <= payload.iat || payload.exp <= nowSeconds ||
      payload.iat > nowSeconds + MAX_FUTURE_SKEW_SECONDS || payload.exp - payload.iat > SESSION_TTL_SECONDS ||
      typeof payload.nonce !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.nonce)) {
    throw new Error("Session expired. Reopen NOVARA from Telegram.");
  }
  return { userId: payload.sub, deviceHash: payload.device };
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
      body: JSON.stringify({ p_telegram_user_id: "1", p_device_id_hash: "0".repeat(64) }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return false;
    const result = await response.json().catch(() => null);
    return result?.ok === true || (result?.ok === false &&
      ["account_review", "device_binding_required"].includes(result.code));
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
async function handleSession(request, env) {
  const body = await parseJson(request);
  const telegram = await verifyTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
  // Bind the player to verified Telegram identity; no biometric data is used.
  const deviceHash = await sha256("novara:telegram-user:" + telegram.userId);
  const bindingHash = await sha256("novara:telegram-binding:" + telegram.userId);
  const binding = await supabaseRpc(env, "novara_bind_device", {
    p_telegram_user_id: telegram.userId,
    p_device_id_hash: deviceHash,
    p_biometric_token_hash: bindingHash
  });
  if (!binding?.ok) {
    const audited = await auditEvent(env, { telegram_user_id: Number(telegram.userId), event_code: "telegram_account_binding_rejected", severity: "medium", details: { code: String(binding?.code || "binding_failed").slice(0, 80) } });
    if (!audited) return json({ ok: false, error: "Security audit is temporarily unavailable. Please retry." }, 503);
    const conflict = ["device_already_registered", "user_device_change_review", "biometric_token_mismatch"].includes(binding?.code);
    const message = binding?.code === "biometric_token_mismatch" ? "Telegram account binding conflict." : (binding?.message || "This Telegram account cannot be bound.");
    return json({ ok: false, error: message, code: binding?.code || "binding_failed" }, conflict ? 409 : 403);
  }
  const audited = await auditEvent(env, { telegram_user_id: Number(telegram.userId), event_code: "telegram_account_bound", severity: "info", details: { existing: binding.existing === true } });
  if (!audited) return json({ ok: false, error: "Security audit is temporarily unavailable. Please retry." }, 503);
  const sessionToken = await createSessionToken(telegram.userId, deviceHash, env.NOVARA_SESSION_SECRET);
  return json({ ok: true, sessionToken, expiresIn: SESSION_TTL_SECONDS });
}
async function sessionFromRequest(request, env) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer\s+([A-Za-z0-9._-]+)$/i)?.[1] || "";
  return verifySessionToken(token, env.NOVARA_SESSION_SECRET);
}
async function handleMe(request, env) {
  const session = await sessionFromRequest(request, env);
  const result = await supabaseRpc(env, "novara_get_player_stats", {
    p_telegram_user_id: session.userId, p_device_id_hash: session.deviceHash
  });
  if (!result?.ok) return json({ ok: false, error: "Account is not bound to this device." }, 403);
  return json(result);
}
async function handleTap(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (typeof body.tapId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.tapId)) {
    return json({ ok: false, error: "A valid tap request ID is required." }, 400);
  }
  const result = await supabaseRpc(env, "novara_award_tap", {
    p_telegram_user_id: session.userId, p_device_id_hash: session.deviceHash, p_tap_id: body.tapId
  });
  if (result?.code === "daily_limit") {
    await auditEvent(env, {
      telegram_user_id: Number(session.userId),
      event_code: "daily_limit_reached",
      severity: "low",
      details: { todayPoints: Number(result.todayPoints || 0) }
    });
  }
  const expectedGameplayState = ["cooldown", "daily_limit", "challenge_required"].includes(result?.code);
  return json(result, result?.ok || expectedGameplayState ? 200 : 403);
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
    p_telegram_user_id: session.userId, p_device_id_hash: session.deviceHash,
    p_challenge_id: body.challengeId, p_choice: "TURNSTILE_VERIFIED"
  });
  return json(result, result?.ok || result?.code === "challenge_expired" ? 200 : 403);
}
function securityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("cross-origin-resource-policy", "same-origin");
  headers.set("referrer-policy", "no-referrer");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  headers.set("content-security-policy", "default-src 'self'; script-src 'self' https://telegram.org https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; form-action 'self'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests; frame-ancestors https://web.telegram.org https://*.telegram.org");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
        if (url.pathname === "/api/session" && request.method === "POST") return await handleSession(request, env);
        if (url.pathname === "/api/me" && request.method === "POST") return await handleMe(request, env);
        if (url.pathname === "/api/tap" && request.method === "POST") return await handleTap(request, env);
        if (url.pathname === "/api/challenge/solve" && request.method === "POST") return await handleChallengeSolve(request, env, url.hostname);
        return json({ ok: false, error: "Not found." }, 404);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed.";
        const status = /expired|signature|telegram session/i.test(message) ? 401
          : /database|not configured|could not be reached/i.test(message) ? 503 : 400;
        return json({ ok: false, error: message }, status);
      }
    }
    const asset = await env.ASSETS.fetch(request);
    return securityHeaders(asset);
  }
};
export { buildSupabaseHeaders, createSessionToken, verifySessionToken, verifyTurnstileToken };
