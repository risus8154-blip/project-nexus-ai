import test from "node:test";
import assert from "node:assert/strict";
import { validateGameAdapterManifest } from "./nexus-game-agent-manifest.mjs";

const now = Date.parse("2026-12-03T12:00:00.000Z");
const hash = "a".repeat(64);
const good = {
  manifestVersion: 1,
  gameId: "publisher:sample-game",
  displayName: "Sample Game",
  publisher: "Sample Publisher",
  officialDomains: ["sample.example"],
  evidence: [{ source: "official_api_docs", url: "https://docs.sample.example/api", observedAt: "2026-12-02T12:00:00.000Z", sha256: hash }],
  authentication: { methods: ["official_oauth_pkce"], officialRegistrationApi: false, issuer: "https://auth.sample.example" },
  capabilities: { readOnly: ["read_account_status"], gameplayModes: [] },
  adapter: { id: "sample-readonly", version: "1.0.0", entrypoint: "adapters/sample.ts", certified: true }
};

test("accepts a minimal manifest with fresh official evidence", () => {
  assert.equal(validateGameAdapterManifest(good, { now }).valid, true);
});
test("rejects missing, unknown, or malformed top-level fields", () => {
  assert.throws(() => validateGameAdapterManifest(null, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, unreviewed: true }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, manifestVersion: 2 }, { now }));
});
test("rejects wildcard domains, non-HTTPS and foreign evidence URLs", () => {
  assert.throws(() => validateGameAdapterManifest({ ...good, officialDomains: ["*.sample.example"] }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, evidence: [{ ...good.evidence[0], url: "http://sample.example/api" }] }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, evidence: [{ ...good.evidence[0], url: "https://attacker.example/api" }] }, { now }));
});
test("rejects unofficial, stale, future and expired evidence", () => {
  for (const evidence of [
    { ...good.evidence[0], source: "search_snippet" },
    { ...good.evidence[0], observedAt: "2026-09-01T00:00:00Z" },
    { ...good.evidence[0], observedAt: "2027-01-01T00:00:00Z" },
    { ...good.evidence[0], expiresAt: "2026-12-02T00:00:00Z" }
  ]) assert.throws(() => validateGameAdapterManifest({ ...good, evidence: [evidence] }, { now }));
});
test("requires official authentication methods and issuer domain", () => {
  assert.throws(() => validateGameAdapterManifest({ ...good, authentication: { methods: ["password_harvest"], officialRegistrationApi: true } }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, authentication: { ...good.authentication, issuer: "https://attacker.example" } }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, authentication: { methods: ["none"], officialRegistrationApi: true } }, { now }));
});
test("gameplay modes must cite current evidence and a certified adapter", () => {
  const mode = { mode: "sandbox", permittedActions: ["move"], evidenceSha256: hash };
  assert.equal(validateGameAdapterManifest({ ...good, capabilities: { ...good.capabilities, gameplayModes: [mode] } }, { now }).gameplayModes, 1);
  assert.throws(() => validateGameAdapterManifest({ ...good, capabilities: { ...good.capabilities, gameplayModes: [{ ...mode, evidenceSha256: "b".repeat(64) }] } }, { now }));
  assert.throws(() => validateGameAdapterManifest({ ...good, adapter: { ...good.adapter, certified: false }, capabilities: { ...good.capabilities, gameplayModes: [mode] } }, { now }));
});
