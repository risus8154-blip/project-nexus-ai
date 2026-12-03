/**
 * NEXUS Game Agent permission gate.
 * Fail-closed: no third-party game action is executable without current,
 * explicit evidence that the game's rules permit the exact action.
 */
const ACTIONS = new Set(["account_registration", "gameplay", "claim_rewards"]);

export function evaluateGameAction({ action, evidence = {}, approvals = {} } = {}) {
  if (!ACTIONS.has(action)) return { allowed: false, reason: "unsupported_action" };
  if (evidence.restrictionsDetected === true) {
    return { allowed: false, reason: "game_restrictions_detected" };
  }
  if (evidence.captchaRequired === true || evidence.kycRequired === true ||
      evidence.antiBotControl === true || evidence.antiCheatControl === true ||
      evidence.termsProhibitAutomation === true) {
    return { allowed: false, reason: "restricted_or_human_verification_required" };
  }
  if (evidence.officialInterface !== true || evidence.documentedPermission !== true) {
    return { allowed: false, reason: "official_permission_not_verified" };
  }
  if (action === "account_registration" && approvals.userConsent !== true) {
    return { allowed: false, reason: "user_consent_required" };
  }
  if (action === "account_registration" && evidence.officialRegistrationApi !== true) {
    return { allowed: false, reason: "official_registration_api_required" };
  }
  if (action === "claim_rewards" && approvals.rewardClaim !== true) {
    return { allowed: false, reason: "reward_claim_approval_required" };
  }
  return { allowed: true, reason: "documented_official_permission", requiresHumanApproval:
    action === "account_registration" || action === "claim_rewards" };
}

export function schedulerDecision({ enabled, gameStatus, permission, nextRunAt, now = Date.now() } = {}) {
  if (enabled !== true) return { run: false, reason: "scheduler_disabled" };
  if (gameStatus !== "active") return { run: false, reason: "game_not_active" };
  if (permission?.allowed !== true) return { run: false, reason: "permission_gate_blocked" };
  const next = typeof nextRunAt === "number" ? nextRunAt : Date.parse(nextRunAt);
  if (!Number.isFinite(next) || next > now) return { run: false, reason: "not_due" };
  return { run: true, reason: "permitted_task_due" };
}
