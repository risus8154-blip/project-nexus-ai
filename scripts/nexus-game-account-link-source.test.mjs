import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../supabase/functions/nexus-game-account-link/index.ts", import.meta.url), "utf8");
test("OAuth broker keeps PKCE verifier and tokens server-side with AES-GCM", () => {
  assert.match(source, /NEXUS_GAME_TOKEN_ENCRYPTION_KEY/); assert.match(source, /name: "AES-GCM"/);
  assert.match(source, /code_challenge_method/); assert.match(source, /pkce_verifier_ciphertext/);
  assert.match(source, /access_token_ciphertext/); assert.match(source, /refresh_token_ciphertext/);
});
test("OAuth callback uses one-time expiring state and exact HTTPS host/redirect allowlists", () => {
  assert.match(source, /state_hash/); assert.match(source, /\.is\("consumed_at", null\)/);
  assert.match(source, /\.gt\("expires_at", now\)/); assert.match(source, /provider_redirect_uri_not_exact/);
  assert.match(source, /provider_endpoint_host_not_approved/); assert.match(source, /redirect: "error"/);
});
test("account broker validates NEXUS identity and never logs or returns provider tokens", () => {
  assert.match(source, /client\.auth\.getUser\(\)/); assert.match(source, /route === "disconnect"/);
  assert.doesNotMatch(source, /console\.(?:log|info|debug)\s*\(/);
  assert.doesNotMatch(source, /JSON\.stringify\(tokenPayload\)/); assert.doesNotMatch(source, /access_token:\s*accessToken/);
});
