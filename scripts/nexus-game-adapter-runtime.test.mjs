import test from "node:test";
import assert from "node:assert/strict";
import { authorizeGameAdapter } from "./nexus-game-adapter-runtime.mjs";
const now = Date.parse("2026-12-04T07:00:00.000Z");
const evidenceHash = "a".repeat(64);
const manifest = {
  manifestVersion: 1, gameId: "publisher:sample-game", displayName: "Sample Game", publisher: "Sample Publisher",
  officialDomains: ["sample.example"],
  evidence: [{ source: "official_api_docs", url: "https://docs.sample.example/api", observedAt: "2026-12-03T07:00:00.000Z", sha256: evidenceHash }],
  authentication: { methods: ["official_oauth_pkce"], officialRegistrationApi: false, issuer: "https://auth.sample.example" },
  capabilities: { readOnly: ["read_account_status"], gameplayModes: [{ mode: "sandbox", permittedActions: ["move"], evidenceSha256: evidenceHash }] },
  adapter: { id: "sample-adapter", version: "1.0.0", entrypoint: "adapters/sample.mjs", certified: true }
};
const adapter = { id: "sample-adapter", version: "1.0.0" };
const approvals = { userConsent: true, accountCreationScope: true, gameplayScope: true };

test("allows a declared, certified read-only integration with fresh official evidence", () => {
  const result = authorizeGameAdapter({ manifest, adapter, action: "read_account_status", now });
  assert.equal(result.allowed, true); assert.equal(result.entrypoint, "adapters/sample.mjs");
});
test("denies missing, uncertified, mismatched and path-traversal adapters", () => {
  assert.equal(authorizeGameAdapter({ manifest, action: "read_account_status", now }).reason, "adapter_or_manifest_missing");
  assert.equal(authorizeGameAdapter({ manifest, adapter: { ...adapter, version: "2.0" }, action: "read_account_status", now }).reason, "adapter_identity_mismatch");
  const uncertified = { ...manifest, adapter: { ...manifest.adapter, certified: false } };
  assert.equal(authorizeGameAdapter({ manifest: uncertified, adapter, action: "read_account_status", now }).reason, "adapter_not_certified_or_entrypoint_invalid");
  const traversal = { ...manifest, adapter: { ...manifest.adapter, entrypoint: "../unsafe.mjs" } };
  assert.equal(authorizeGameAdapter({ manifest: traversal, adapter, action: "read_account_status", now }).allowed, false);
});
test("denies undeclared capabilities and unknown actions", () => {
  assert.equal(authorizeGameAdapter({ manifest, adapter, action: "gameplay", gameMode: "ranked", gameAction: "move", approvals, now }).reason, "game_mode_or_action_not_explicitly_permitted");
  assert.equal(authorizeGameAdapter({ manifest, adapter, action: "read_private_wallet", now }).reason, "unsupported_action");
});
test("gameplay requires the exact declared mode, action, fresh evidence and consent", () => {
  const missingConsent = authorizeGameAdapter({ manifest, adapter, action: "gameplay", gameMode: "sandbox", gameAction: "move", approvals: {}, now });
  assert.equal(missingConsent.allowed, false); assert.equal(missingConsent.reason, "standing_gameplay_scope_required");
  const allowed = authorizeGameAdapter({ manifest, adapter, action: "gameplay", gameMode: "sandbox", gameAction: "move", approvals, now });
  assert.equal(allowed.allowed, true); assert.equal(allowed.permittedGameAction, "move");
  assert.equal(authorizeGameAdapter({ manifest, adapter, action: "gameplay", gameMode: "sandbox", gameAction: "trade", approvals, now }).allowed, false);
});
test("registration requires a documented official registration API plus explicit scope", () => {
  assert.equal(authorizeGameAdapter({ manifest, adapter, action: "account_registration", approvals, now }).reason, "official_registration_api_required");
  const signupManifest = { ...manifest, authentication: { methods: ["documented_account_linking"], officialRegistrationApi: true } };
  assert.equal(authorizeGameAdapter({ manifest: signupManifest, adapter, action: "account_registration", now }).reason, "standing_user_consent_required");
  assert.equal(authorizeGameAdapter({ manifest: signupManifest, adapter, action: "account_registration", approvals, now }).allowed, true);
});
test("stale or mismatched official evidence fails closed", () => {
  const stale = { ...manifest, evidence: [{ ...manifest.evidence[0], observedAt: "2026-09-01T00:00:00.000Z" }] };
  assert.equal(authorizeGameAdapter({ manifest: stale, adapter, action: "read_account_status", now }).allowed, false);
  const badMode = { ...manifest, capabilities: { ...manifest.capabilities, gameplayModes: [{ ...manifest.capabilities.gameplayModes[0], evidenceSha256: "b".repeat(64) }] } };
  assert.equal(authorizeGameAdapter({ manifest: badMode, adapter, action: "gameplay", gameMode: "sandbox", gameAction: "move", approvals, now }).allowed, false);
});
