import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const APP_ORIGIN = "https://project-nexus-ai.risus8154.workers.dev";
const APP_ORIGINS = new Set([APP_ORIGIN]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const MAX_BODY_BYTES = 4096;

function json(body: unknown, status = 200, origin?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Pragma": "no-cache",
    "Vary": "Origin",
  });
  if (origin && APP_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}
function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const value of bytes) binary += String.fromCharCode(value);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function randomToken(length = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(length)));
}
function encryptionKey(): Promise<CryptoKey> {
  const secret = Deno.env.get("NEXUS_GAME_TOKEN_ENCRYPTION_KEY");
  if (!secret) throw new Error("server_encryption_not_configured");
  const raw = fromB64(secret);
  if (raw.byteLength !== 32) throw new Error("server_encryption_key_invalid");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptSecret(value: string): Promise<string> {
  const key = await encryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(value));
  return "v1." + b64url(iv) + "." + b64url(new Uint8Array(encrypted));
}
async function decryptSecret(value: string): Promise<string> {
  const [version, ivText, dataText] = value.split(".");
  if (version !== "v1" || !ivText || !dataText) throw new Error("stored_secret_format_invalid");
  const key = await encryptionKey();
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivText) }, key, fromB64(dataText));
  return decoder.decode(plain);
}
async function readBounded(response: Response, limit = 32768): Promise<string> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > limit) throw new Error("provider_response_too_large");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new Error("provider_response_too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decoder.decode(joined);
}
async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await readBounded(response);
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error("provider_returned_invalid_json"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("provider_response_shape_invalid");
  return value as Record<string, unknown>;
}
function providersConfig(): Record<string, unknown> {
  const raw = Deno.env.get("NEXUS_GAME_OAUTH_PROVIDERS_JSON");
  if (!raw) return {};
  if (raw.length > 32768) throw new Error("provider_configuration_too_large");
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("provider_configuration_invalid");
  return value as Record<string, unknown>;
}
function hostAllowed(value: unknown, domains: string[]): URL {
  if (typeof value !== "string") throw new Error("provider_endpoint_missing");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("provider_endpoint_must_be_clean_https");
  if (!domains.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain))) {
    throw new Error("provider_endpoint_host_not_approved");
  }
  return url;
}
function parseProvider(slug: string): Record<string, any> | null {
  const config = providersConfig()[slug];
  if (!config || typeof config !== "object" || Array.isArray(config)) return null;
  const provider = config as Record<string, any>;
  const domains = provider.officialDomains;
  if (!Array.isArray(domains) || !domains.length || domains.some((d: unknown) => typeof d !== "string" || !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(d) || d.includes(".."))) {
    throw new Error("provider_domains_invalid");
  }
  hostAllowed(provider.authorizationEndpoint, domains);
  hostAllowed(provider.tokenEndpoint, domains);
  hostAllowed(provider.userinfoEndpoint, domains);
  if (typeof provider.clientId !== "string" || !provider.clientId.trim()) {
    throw new Error("provider_client_id_missing");
  }
  if (!["none", "client_secret_post", "client_secret_basic"].includes(provider.clientAuthMethod)) {
    throw new Error("provider_client_auth_method_invalid");
  }
  if (provider.clientAuthMethod !== "none" && (typeof provider.clientSecret !== "string" || !provider.clientSecret)) {
    throw new Error("provider_client_credentials_missing");
  }
  if (provider.displayName !== undefined && (typeof provider.displayName !== "string" || !provider.displayName.trim() || provider.displayName.length > 100)) {
    throw new Error("provider_display_name_invalid");
  }
  if (!Array.isArray(provider.scopes) || provider.scopes.length < 1 || provider.scopes.length > 20 ||
      provider.scopes.some((scope: unknown) => typeof scope !== "string" || !/^[a-zA-Z0-9:._/-]{1,100}$/.test(scope))) {
    throw new Error("provider_scopes_invalid");
  }
  if (provider.subjectClaim !== "sub") throw new Error("provider_subject_claim_must_be_sub");
  if (provider.displayNameClaim && !["name", "preferred_username", "username"].includes(provider.displayNameClaim)) {
    throw new Error("provider_display_name_claim_invalid");
  }
  const expectedRedirect = SUPABASE_URL.replace(/\/+$/, "") +
    "/functions/v1/nexus-game-account-link?route=callback&game=" + encodeURIComponent(slug);
  if (provider.redirectUri !== expectedRedirect) throw new Error("provider_redirect_uri_not_exact");
  return provider;
}
function adminClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("server_database_configuration_missing");
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}
async function authenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization) || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}
async function requestBody(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) throw new Error("request_body_too_large");
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("request_body_too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  const parsed = JSON.parse(decoder.decode(joined));
  return object(parsed);
}
function callbackRedirect(status: "success" | "failed"): Response {
  const target = new URL("/", APP_ORIGIN);
  target.searchParams.set("game_link", status);
  return new Response(null, {
    status: 303,
    headers: { Location: target.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
async function handleProviders(request: Request, origin?: string): Promise<Response> {
  const user = await authenticatedUser(request);
  if (!user) return json({ ok: false, error: "A valid NEXUS sign-in is required." }, 401, origin);
  const config = providersConfig();
  try { await encryptionKey(); } catch {
    return json({ ok: true, providers: [], notice: "Secure server-side OAuth token encryption is not configured." }, 200, origin);
  }
  const admin = adminClient();
  const providers: Array<{ game_slug: string; display_name: string; official_domains: string[] }> = [];
  for (const slug of Object.keys(config).slice(0, 50)) {
    if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug)) continue;
    try {
      const provider = parseProvider(slug);
      if (!provider) continue;
      const { data: registry, error } = await admin
        .from("nexus_game_agent_registry")
        .select("official_domain,active,official_api_docs_url,evidence_expires_at,automation_status,permitted_actions")
        .eq("game_slug", slug)
        .maybeSingle();
      if (error || !registry || registry.active !== true || registry.automation_status !== "permitted" ||
          !Array.isArray(registry.permitted_actions) || !registry.permitted_actions.includes("gameplay") ||
          !registry.official_api_docs_url || !registry.evidence_expires_at ||
          Date.parse(registry.evidence_expires_at) <= Date.now()) continue;
      const gameDomain = String(registry.official_domain || "");
      if (!provider.officialDomains.some((domain: string) => gameDomain === domain ||
          gameDomain.endsWith("." + domain) || domain.endsWith("." + gameDomain))) continue;
      providers.push({
        game_slug: slug,
        display_name: String(provider.displayName || slug).slice(0, 100),
        official_domains: provider.officialDomains.slice(0, 10),
      });
    } catch {
      // Invalid/incomplete provider registrations are omitted, never exposed as eligible.
    }
  }
  return json({ ok: true, providers }, 200, origin);
}
async function handleStart(request: Request, origin?: string): Promise<Response> {
  const user = await authenticatedUser(request);
  if (!user) return json({ ok: false, error: "A valid NEXUS sign-in is required." }, 401, origin);
  let body: Record<string, unknown>;
  try { body = await requestBody(request); } catch { return json({ ok: false, error: "Invalid request body." }, 400, origin); }
  if (body.action !== "start_link" || typeof body.game_slug !== "string" || !/^[a-z0-9][a-z0-9-]{1,79}$/.test(body.game_slug)) {
    return json({ ok: false, error: "Only a valid start_link request is supported." }, 400, origin);
  }
  const slug = body.game_slug;
  let provider: Record<string, any> | null;
  try { provider = parseProvider(slug); } catch { return json({ ok: false, error: "The configured official game provider failed validation." }, 503, origin); }
  if (!provider) return json({ ok: false, error: "This game has no configured official OAuth provider yet." }, 503, origin);
  try { await encryptionKey(); } catch { return json({ ok: false, error: "Secure server token encryption is not configured yet." }, 503, origin); }

  const admin = adminClient();
  const { data: registry, error: registryError } = await admin
    .from("nexus_game_agent_registry")
    .select("game_slug,official_domain,active,official_api_docs_url,evidence_expires_at,automation_status,permitted_actions")
    .eq("game_slug", slug)
    .maybeSingle();
  if (registryError || !registry || registry.active !== true || registry.automation_status !== "permitted" ||
      !Array.isArray(registry.permitted_actions) || !registry.permitted_actions.includes("gameplay") ||
      !registry.official_api_docs_url || !registry.evidence_expires_at ||
      Date.parse(registry.evidence_expires_at) <= Date.now()) {
    return json({ ok: false, error: "Current official game integration evidence is missing or expired." }, 403, origin);
  }
  const gameDomain = String(registry.official_domain || "");
  if (!provider.officialDomains.some((domain: string) => gameDomain === domain || gameDomain.endsWith("." + domain) || domain.endsWith("." + gameDomain))) {
    return json({ ok: false, error: "The OAuth provider is not linked to the verified game domain." }, 403, origin);
  }

  const state = randomToken(32);
  const verifier = randomToken(48);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const stateHash = await sha256Hex(state);
  const encryptedVerifier = await encryptSecret(verifier);
  const now = Date.now();
  const expiresAt = new Date(now + 5 * 60 * 1000).toISOString();
  const { error: insertError } = await admin.from("nexus_game_oauth_transactions").insert({
    user_id: user.id,
    game_slug: slug,
    state_hash: stateHash,
    pkce_verifier_ciphertext: encryptedVerifier,
    redirect_uri: provider.redirectUri,
    scopes: provider.scopes,
    expires_at: expiresAt,
  });
  if (insertError) return json({ ok: false, error: "Could not create a secure account-link session." }, 503, origin);

  const authorization = hostAllowed(provider.authorizationEndpoint, provider.officialDomains);
  authorization.searchParams.set("response_type", "code");
  authorization.searchParams.set("client_id", provider.clientId);
  authorization.searchParams.set("redirect_uri", provider.redirectUri);
  authorization.searchParams.set("code_challenge", challenge);
  authorization.searchParams.set("code_challenge_method", "S256");
  authorization.searchParams.set("state", state);
  authorization.searchParams.set("scope", provider.scopes.join(" "));
  if (typeof provider.authorizationPrompt === "string" && /^[a-zA-Z0-9 _-]{1,40}$/.test(provider.authorizationPrompt)) {
    authorization.searchParams.set("prompt", provider.authorizationPrompt);
  }
  return json({ ok: true, authorization_url: authorization.toString(), expires_in: 300 }, 200, origin);
}
async function handleCallback(request: Request, slug: string): Promise<Response> {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(state)) return callbackRedirect("failed");
  let provider: Record<string, any> | null;
  try { provider = parseProvider(slug); } catch { return callbackRedirect("failed"); }
  if (!provider) return callbackRedirect("failed");
  let stateHash: string;
  try { stateHash = await sha256Hex(state); } catch { return callbackRedirect("failed"); }

  const admin = adminClient();
  const { data: registry, error: registryError } = await admin.from("nexus_game_agent_registry")
    .select("official_domain,active,official_api_docs_url,evidence_expires_at,automation_status,permitted_actions")
    .eq("game_slug", slug).maybeSingle();
  if (registryError || !registry || registry.active !== true || registry.automation_status !== "permitted" ||
      !Array.isArray(registry.permitted_actions) || !registry.permitted_actions.includes("gameplay") ||
      !registry.official_api_docs_url || !registry.evidence_expires_at ||
      Date.parse(registry.evidence_expires_at) <= Date.now() ||
      !provider.officialDomains.some((domain: string) => String(registry.official_domain || "") === domain ||
        String(registry.official_domain || "").endsWith("." + domain) || domain.endsWith("." + String(registry.official_domain || "")))) {
    return callbackRedirect("failed");
  }
  const now = new Date().toISOString();
  const { data: transaction, error: consumeError } = await admin
    .from("nexus_game_oauth_transactions")
    .update({ consumed_at: now })
    .eq("state_hash", stateHash)
    .eq("game_slug", slug)
    .is("consumed_at", null)
    .gt("expires_at", now)
    .select("id,user_id,game_slug,pkce_verifier_ciphertext,redirect_uri,scopes,expires_at")
    .maybeSingle();
  if (consumeError || !transaction) return callbackRedirect("failed");
  if (url.searchParams.get("error")) return callbackRedirect("failed");
  const code = url.searchParams.get("code") || "";
  if (!code || code.length > 4096 || /[\r\n]/.test(code)) return callbackRedirect("failed");

  try {
    const verifier = await decryptSecret(transaction.pkce_verifier_ciphertext);
    const tokenEndpoint = hostAllowed(provider.tokenEndpoint, provider.officialDomains);
    const form = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: transaction.redirect_uri,
      client_id: provider.clientId,
      code_verifier: verifier,
    });
    const headers = new Headers({ "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" });
    if (provider.clientAuthMethod === "client_secret_basic") {
      headers.set("Authorization", "Basic " + btoa(provider.clientId + ":" + provider.clientSecret));
      form.delete("client_id");
    } else if (provider.clientAuthMethod === "client_secret_post") {
      form.set("client_secret", provider.clientSecret);
    }
    const tokenResponse = await fetch(tokenEndpoint.toString(), {
      method: "POST",
      headers,
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) return callbackRedirect("failed");
    const tokenPayload = await readJson(tokenResponse);
    const accessToken = tokenPayload.access_token;
    const refreshToken = tokenPayload.refresh_token;
    const tokenType = typeof tokenPayload.token_type === "string" ? tokenPayload.token_type : "Bearer";
    if (typeof accessToken !== "string" || !accessToken || accessToken.length > 8192 || tokenType.toLowerCase() !== "bearer") {
      return callbackRedirect("failed");
    }
    if (refreshToken !== undefined && (typeof refreshToken !== "string" || refreshToken.length > 8192)) return callbackRedirect("failed");

    const userinfoEndpoint = hostAllowed(provider.userinfoEndpoint, provider.officialDomains);
    const profileResponse = await fetch(userinfoEndpoint.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!profileResponse.ok) return callbackRedirect("failed");
    const profile = await readJson(profileResponse);
    const subject = profile.sub;
    if (typeof subject !== "string" || !subject.trim() || subject.length > 255) return callbackRedirect("failed");
    const displayClaim = provider.displayNameClaim || "name";
    const displayRaw = profile[displayClaim];
    const displayName = typeof displayRaw === "string" ? displayRaw.replace(/[\r\n\t]+/g, " ").slice(0, 120) : "";

    const expiresIn = Number(tokenPayload.expires_in);
    const expiresAt = Number.isFinite(expiresIn) && expiresIn > 0
      ? new Date(Date.now() + Math.min(expiresIn, 31536000) * 1000).toISOString()
      : null;
    const { data: link, error: linkError } = await admin
      .from("nexus_game_account_links")
      .upsert({
        user_id: transaction.user_id,
        game_slug: slug,
        provider_subject: subject,
        display_name: displayName,
        provider_scopes: Array.isArray(transaction.scopes) ? transaction.scopes : [],
        link_status: "linked",
        linked_at: new Date().toISOString(),
        last_verified_at: new Date().toISOString(),
        token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,game_slug" })
      .select("id")
      .single();
    if (linkError || !link) return callbackRedirect("failed");

    const accessCipher = await encryptSecret(accessToken);
    const refreshCipher = typeof refreshToken === "string" ? await encryptSecret(refreshToken) : null;
    const { error: tokenError } = await admin.from("nexus_game_oauth_tokens").upsert({
      link_id: link.id,
      user_id: transaction.user_id,
      access_token_ciphertext: accessCipher,
      refresh_token_ciphertext: refreshCipher,
      token_type: "Bearer",
      scopes: Array.isArray(transaction.scopes) ? transaction.scopes : [],
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    }, { onConflict: "link_id" });
    if (tokenError) {
      await admin.from("nexus_game_account_links").update({ link_status: "error" }).eq("id", link.id);
      return callbackRedirect("failed");
    }
    return callbackRedirect("success");
  } catch {
    return callbackRedirect("failed");
  }
}
async function handleStatus(request: Request, origin?: string): Promise<Response> {
  const user = await authenticatedUser(request);
  if (!user) return json({ ok: false, error: "A valid NEXUS sign-in is required." }, 401, origin);
  const admin = adminClient();
  const { data, error } = await admin.from("nexus_game_account_links")
    .select("id,game_slug,display_name,provider_scopes,link_status,linked_at,last_verified_at,token_expires_at")
    .eq("user_id", user.id).order("updated_at", { ascending: false });
  if (error) return json({ ok: false, error: "Could not load linked game accounts." }, 503, origin);
  return json({ ok: true, accounts: data || [] }, 200, origin);
}
async function handleDisconnect(request: Request, origin?: string): Promise<Response> {
  const user = await authenticatedUser(request);
  if (!user) return json({ ok: false, error: "A valid NEXUS sign-in is required." }, 401, origin);
  let body: Record<string, unknown>;
  try { body = await requestBody(request); } catch { return json({ ok: false, error: "Invalid request body." }, 400, origin); }
  const slug = body.game_slug;
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug)) return json({ ok: false, error: "Invalid game selection." }, 400, origin);
  const admin = adminClient();
  const { data: link, error: lookupError } = await admin.from("nexus_game_account_links")
    .select("id").eq("user_id", user.id).eq("game_slug", slug).maybeSingle();
  if (lookupError) return json({ ok: false, error: "Could not find this account link." }, 503, origin);
  if (!link) return json({ ok: true, disconnected: false }, 200, origin);
  const { error: tokenError } = await admin.from("nexus_game_oauth_tokens").delete().eq("link_id", link.id).eq("user_id", user.id);
  if (tokenError) return json({ ok: false, error: "Could not revoke the stored token." }, 503, origin);
  const { error: updateError } = await admin.from("nexus_game_account_links")
    .update({ link_status: "revoked", token_expires_at: null, updated_at: new Date().toISOString() })
    .eq("id", link.id).eq("user_id", user.id);
  if (updateError) return json({ ok: false, error: "Could not mark the account link as revoked." }, 503, origin);
  return json({ ok: true, disconnected: true }, 200, origin);
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") || undefined;
  if (origin && !APP_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed." }, 403);
  if (request.method === "OPTIONS") return json({ ok: true }, 200, origin);
  const url = new URL(request.url);
  const route = url.searchParams.get("route") || "";
  try {
    if (route === "callback" && request.method === "GET") {
      const slug = url.searchParams.get("game") || "";
      if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug)) return callbackRedirect("failed");
      return await handleCallback(request, slug);
    }
    if (route === "status" && request.method === "GET") return await handleStatus(request, origin);
    if (route === "providers" && request.method === "GET") return await handleProviders(request, origin);
    if (route === "start" && request.method === "POST") return await handleStart(request, origin);
    if (route === "disconnect" && request.method === "POST") return await handleDisconnect(request, origin);
    return json({ ok: false, error: "Unsupported account-link route." }, 404, origin);
  } catch {
    return json({ ok: false, error: "Account-link request could not be completed." }, 503, origin);
  }
});
