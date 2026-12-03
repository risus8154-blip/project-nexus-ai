import test from "node:test";
import assert from "node:assert/strict";
import { evaluateGameAction, schedulerDecision } from "./nexus-game-agent-policy.mjs";

const now = Date.parse("2026-12-03T12:00:00.000Z");
const base = {
  source: "official_api_docs",
  observedAt: "2026-12-02T12:00:00.000Z",
  gameId: "publisher:sample-game",
  officialInterface: true,
  documentedPermission: true,
};
const standing = { userConsent: true, accountCreationScope: true, gameplayScope: true };

test("unknown actions and missing evidence fail closed", () => {
  assert.equal(evaluateGameAction({ action: "unknown", now }).reason, "unsupported_action");
  assert.equal(evaluateGameAction({ action: "gameplay", now }).allowed, false);
});
test("only fresh official publisher evidence can authorize actions", () => {
  assert.equal(evaluateGameAction({ action: "read_public_profile", evidence: { ...base, readOnlyAllowed: true }, now }).allowed, true);
  assert.equal(evaluateGameAction({ action: "gameplay", evidence: { ...base, observedAt: "2026-10-01T00:00:00Z", mode: "ranked", modePermitted: true, gameplayActionPermitted: true }, approvals: standing, now }).reason, "current_official_evidence_required");
  assert.equal(evaluateGameAction({ action: "gameplay", evidence: { ...base, source: "search_snippet", mode: "ranked", modePermitted: true, gameplayActionPermitted: true }, approvals: standing, now }).allowed, false);
});
test("all listed anti-abuse and verification restrictions block automation", () => {
  for (const key of ["restrictionsDetected", "captchaRequired", "kycRequired", "antiBotControl", "antiCheatControl", "rateLimitEvasionRequired", "termsProhibitAutomation"]) {
    assert.equal(evaluateGameAction({ action: "gameplay", evidence: { ...base, [key]: true, mode: "ranked", modePermitted: true, gameplayActionPermitted: true }, approvals: standing, now }).allowed, false, key);
  }
});
test("gameplay needs exact mode evidence and a standing scope", () => {
  const evidence = { ...base, mode: "ranked", modePermitted: true, gameplayActionPermitted: true };
  assert.equal(evaluateGameAction({ action: "gameplay", evidence, now }).reason, "standing_gameplay_scope_required");
  assert.equal(evaluateGameAction({ action: "gameplay", evidence, approvals: standing, now }).allowed, true);
  assert.equal(evaluateGameAction({ action: "gameplay", evidence: { ...evidence, modePermitted: false }, approvals: standing, now }).allowed, false);
});
test("account registration requires official API and explicit standing account-creation scope", () => {
  const evidence = { ...base, officialRegistrationApi: true };
  assert.equal(evaluateGameAction({ action: "account_registration", evidence, now }).reason, "standing_user_consent_required");
  assert.equal(evaluateGameAction({ action: "account_registration", evidence, approvals: { userConsent: true }, now }).reason, "account_creation_scope_not_authorized");
  assert.equal(evaluateGameAction({ action: "account_registration", evidence, approvals: standing, now }).allowed, true);
  assert.equal(evaluateGameAction({ action: "account_registration", evidence: base, approvals: standing, now }).allowed, false);
});
test("expired evidence fails closed", () => {
  assert.equal(evaluateGameAction({ action: "read_account_status", evidence: { ...base, expiresAt: "2026-12-02T00:00:00Z", readOnlyAllowed: true }, now }).allowed, false);
});
test("scheduler runs only active, enabled, permitted and due tasks", () => {
  const permission = { allowed: true };
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "active", permission, nextRunAt: now - 1, now }).run, true);
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "active", permission: { allowed: false }, nextRunAt: now - 1, now }).run, false);
  assert.equal(schedulerDecision({ enabled: false, gameStatus: "active", permission, nextRunAt: now - 1, now }).run, false);
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "paused", permission, nextRunAt: now - 1, now }).run, false);
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "active", permission, nextRunAt: now + 1, now }).reason, "not_due");
});
