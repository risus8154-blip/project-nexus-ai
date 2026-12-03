/**
 * OAuth 2.0 Authorization Code + PKCE (S256) primitives for NEXUS.
 *
 * These helpers do not persist state or exchange tokens. The server-side broker
 * must persist state/verifier in a short-lived encrypted server store, bind it
 * to the signed-in NEXUS user and provider, consume it exactly once on callback,
 * and keep provider tokens out of browser storage, logs, and task payloads.
 */
const encoder = new TextEncoder();
const base64Url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

function randomToken(cryptoImpl, bytes = 32) {
  const data = new Uint8Array(bytes);
  cryptoImpl.getRandomValues(data);
  return base64Url(data);
}

export async function createPkceAuthorizationRequest({
  authorizationEndpoint,
  clientId,
  redirectUri,
  scopes = [],
  allowedAuthorizationHosts = [],
  allowedRedirectUris = [],
  cryptoImpl = globalThis.crypto,
} = {}) {
  if (!cryptoImpl?.subtle || !cryptoImpl?.getRandomValues) throw new Error("Web Crypto is required.");
  if (typeof clientId !== "string" || !clientId.trim()) throw new Error("A registered OAuth client ID is required.");
  const endpoint = new URL(authorizationEndpoint);
  const redirect = new URL(redirectUri);
  if (endpoint.protocol !== "https:" || redirect.protocol !== "https:") throw new Error("OAuth endpoints and redirect URI must use HTTPS.");
  if (endpoint.username || endpoint.password || redirect.username || redirect.password) throw new Error("Credentials are not allowed in OAuth URLs.");
  if (!Array.isArray(allowedAuthorizationHosts) || !allowedAuthorizationHosts.includes(endpoint.hostname)) throw new Error("OAuth authorization host is not in the certified provider allowlist.");
  if (!Array.isArray(allowedRedirectUris) || !allowedRedirectUris.includes(redirect.toString())) throw new Error("OAuth redirect URI is not an exact registered allowlist match.");
  if (!Array.isArray(scopes) || scopes.some(scope => typeof scope !== "string" || !/^[a-zA-Z0-9:._/-]{1,100}$/.test(scope))) throw new Error("Invalid OAuth scopes.");
  const state = randomToken(cryptoImpl);
  const verifier = randomToken(cryptoImpl, 48);
  const digest = await cryptoImpl.subtle.digest("SHA-256", encoder.encode(verifier));
  const challenge = base64Url(digest);
  endpoint.searchParams.set("response_type", "code");
  endpoint.searchParams.set("client_id", clientId);
  endpoint.searchParams.set("redirect_uri", redirect.toString());
  endpoint.searchParams.set("code_challenge", challenge);
  endpoint.searchParams.set("code_challenge_method", "S256");
  endpoint.searchParams.set("state", state);
  if (scopes.length) endpoint.searchParams.set("scope", scopes.join(" "));
  return {
    authorizationUrl: endpoint.toString(),
    state,
    verifier,
    expiresInSeconds: 300,
    storageRequirement: "Persist state and verifier server-side, encrypted, user/provider-bound, single-use; never send verifier to browser or logs."
  };
}

export function validateOAuthCallback({ expectedState, receivedState, providerError, code } = {}) {
  if (providerError) return { valid: false, reason: "provider_denied_or_failed" };
  if (typeof expectedState !== "string" || typeof receivedState !== "string" || expectedState.length < 32 || expectedState !== receivedState) {
    return { valid: false, reason: "oauth_state_mismatch" };
  }
  if (typeof code !== "string" || !code.trim() || code.length > 4096) return { valid: false, reason: "authorization_code_missing_or_invalid" };
  return { valid: true, reason: "state_valid_code_ready_for_server_exchange" };
}
