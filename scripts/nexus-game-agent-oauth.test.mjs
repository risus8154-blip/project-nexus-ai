import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { createPkceAuthorizationRequest, validateOAuthCallback } from "./nexus-game-agent-oauth.mjs";

test("creates HTTPS PKCE S256 request with unpredictable state and verifier", async () => {
  const result = await createPkceAuthorizationRequest({
    authorizationEndpoint: "https://auth.publisher.example/authorize",
    clientId: "registered-public-client",
    redirectUri: "https://nexus.example/oauth/callback",
    scopes: ["profile:read", "game:status"],
    allowedAuthorizationHosts: ["auth.publisher.example"],
    allowedRedirectUris: ["https://nexus.example/oauth/callback"],
    cryptoImpl: webcrypto
  });
  const url = new URL(result.authorizationUrl);
  assert.equal(url.protocol, "https:");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("state"), result.state);
  assert.ok(result.verifier.length >= 43);
  assert.notEqual(result.state, result.verifier);
  assert.equal(result.expiresInSeconds, 300);
});
test("rejects insecure endpoints, credentials in URLs and invalid scopes", async () => {
  const base = { clientId: "client", redirectUri: "https://nexus.example/callback", allowedAuthorizationHosts: ["auth.example"], allowedRedirectUris: ["https://nexus.example/callback"], cryptoImpl: webcrypto };
  await assert.rejects(createPkceAuthorizationRequest({ ...base, authorizationEndpoint: "http://auth.example/authorize" }));
  await assert.rejects(createPkceAuthorizationRequest({ ...base, authorizationEndpoint: "https://user:pass@auth.example/authorize" }));
  await assert.rejects(createPkceAuthorizationRequest({ ...base, authorizationEndpoint: "https://auth.example/authorize", scopes: ["bad scope"] }));
  await assert.rejects(createPkceAuthorizationRequest({ ...base, authorizationEndpoint: "https://evil.example/authorize" }));
  await assert.rejects(createPkceAuthorizationRequest({ ...base, authorizationEndpoint: "https://auth.example/authorize", redirectUri: "https://attacker.example/callback" }));
});
test("callback requires matching state and a bounded authorization code", () => {
  const state = "x".repeat(43);
  assert.equal(validateOAuthCallback({ expectedState: state, receivedState: state, code: "auth-code" }).valid, true);
  assert.equal(validateOAuthCallback({ expectedState: state, receivedState: "y".repeat(43), code: "auth-code" }).reason, "oauth_state_mismatch");
  assert.equal(validateOAuthCallback({ expectedState: state, receivedState: state, providerError: "access_denied" }).valid, false);
  assert.equal(validateOAuthCallback({ expectedState: state, receivedState: state, code: "x".repeat(4097) }).valid, false);
});
