import test from "node:test";
import assert from "node:assert/strict";
import { evaluateGameAction, schedulerDecision } from "./nexus-game-agent-policy.mjs";

const permitted = { officialInterface: true, documentedPermission: true };

test("third-party action is denied by default", () => {
  assert.equal(evaluateGameAction({ action: "gameplay" }).allowed, false);
});
test("gameplay requires official interface and documented permission", () => {
  assert.equal(evaluateGameAction({ action: "gameplay", evidence: permitted }).allowed, true);
  assert.equal(evaluateGameAction({ action: "gameplay", evidence: { officialInterface: true } }).allowed, false);
});
test("anti-cheat, anti-bot, CAPTCHA, KYC and prohibited terms always block", () => {
  for (const key of ["antiCheatControl", "antiBotControl", "captchaRequired", "kycRequired", "termsProhibitAutomation"]) {
    assert.equal(evaluateGameAction({ action: "gameplay", evidence: { ...permitted, [key]: true } }).allowed, false, key);
  }
});
test("registration needs explicit user consent and official registration API", () => {
  const evidence = { ...permitted, officialRegistrationApi: true };
  assert.equal(evaluateGameAction({ action: "account_registration", evidence }).reason, "user_consent_required");
  assert.equal(evaluateGameAction({ action: "account_registration", evidence, approvals: { userConsent: true } }).allowed, true);
});
test("reward claims require a separate approval", () => {
  assert.equal(evaluateGameAction({ action: "claim_rewards", evidence: permitted }).reason, "reward_claim_approval_required");
  assert.equal(evaluateGameAction({ action: "claim_rewards", evidence: permitted, approvals: { rewardClaim: true } }).allowed, true);
});
test("unknown actions fail closed", () => {
  assert.equal(evaluateGameAction({ action: "bypass_anti_cheat", evidence: permitted }).allowed, false);
});
test("24x7 scheduler runs only active, permitted, due tasks", () => {
  const permission = { allowed: true };
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "active", permission, nextRunAt: 10, now: 20 }).run, true);
  assert.equal(schedulerDecision({ enabled: true, gameStatus: "active", permission: { allowed: false }, nextRunAt: 10, now: 20 }).run, false);
  assert.equal(schedulerDecision({ enabled: false, gameStatus: "active", permission, nextRunAt: 10, now: 20 }).run, false);
});
