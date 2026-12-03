/**
 * NEXUS Universal Game Agent policy gate.
 *
 * This module is a runtime guard, not proof that a publisher permits automation.
 * Callers must supply current evidence from official publisher documentation.
 * Unknown, stale, incomplete, or contradictory evidence always fails closed.
 */
const ACTIONS = new Set(["account_registration", "gameplay", "read_public_profile", "read_account_status"]);
const OFFICIAL_SOURCES = new Set(["official_terms", "official_api_docs", "official_developer_docs"]);
const MAX_EVIDENCE_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const BLOCKING_FLAGS = [
  "restrictionsDetected",
  "captchaRequired",
  "kycRequired",
  "antiBotControl",
  "antiCheatControl",
  "rateLimitEvasionRequired",
  "termsProhibitAutomation",
];

function validTimestamp(value) {
  const timestamp = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function evidenceIsCurrent(evidence, now) {
  if (!OFFICIAL_SOURCES.has(evidence.source)) return false;
  const observedAt = validTimestamp(evidence.observedAt);
  if (observedAt === null || observedAt > now || now - observedAt > MAX_EVIDENCE_AGE_MS) return false;
  if (evidence.expiresAt) {
    const expiresAt = validTimestamp(evidence.expiresAt);
    if (expiresAt === null || expiresAt <= now) return false;
  }
  return typeof evidence.gameId === "string" && evidence.gameId.length > 0;
}

export function evaluateGameAction({
  action,
  evidence = {},
  approvals = {},
  now = Date.now(),
} = {}) {
  if (!ACTIONS.has(action)) return { allowed: false, reason: "unsupported_action" };

  for (const flag of BLOCKING_FLAGS) {
    if (evidence[flag] === true) return { allowed: false, reason: "restricted_or_human_verification_required" };
  }

  if (evidenceIsCurrent(evidence, now) !== true) {
    return { allowed: false, reason: "current_official_evidence_required" };
  }
  if (evidence.officialInterface !== true || evidence.documentedPermission !== true) {
    return { allowed: false, reason: "official_permission_not_verified" };
  }

  if (action === "read_public_profile" || action === "read_account_status") {
    if (evidence.readOnlyAllowed !== true) return { allowed: false, reason: "read_only_permission_not_verified" };
    return { allowed: true, reason: "documented_read_only_permission", requiresHumanApproval: false };
  }

  if (action === "account_registration") {
    if (evidence.officialRegistrationApi !== true) {
      return { allowed: false, reason: "official_registration_api_required" };
    }
    if (approvals.userConsent !== true) {
      return { allowed: false, reason: "standing_user_consent_required" };
    }
    if (approvals.accountCreationScope !== true) {
      return { allowed: false, reason: "account_creation_scope_not_authorized" };
    }
    return { allowed: true, reason: "official_registration_with_standing_consent", requiresHumanApproval: false };
  }

  if (action === "gameplay") {
    if (typeof evidence.mode !== "string" || !evidence.mode) {
      return { allowed: false, reason: "exact_game_mode_evidence_required" };
    }
    if (evidence.modePermitted !== true || evidence.gameplayActionPermitted !== true) {
      return { allowed: false, reason: "mode_specific_gameplay_permission_not_verified" };
    }
    if (approvals.gameplayScope !== true) {
      return { allowed: false, reason: "standing_gameplay_scope_required" };
    }
    return { allowed: true, reason: "mode_specific_official_permission", requiresHumanApproval: false };
  }

  return { allowed: false, reason: "default_deny" };
}

export function schedulerDecision({
  enabled,
  gameStatus,
  permission,
  nextRunAt,
  now = Date.now(),
} = {}) {
  if (enabled !== true) return { run: false, reason: "scheduler_disabled" };
  if (gameStatus !== "active") return { run: false, reason: "game_not_active" };
  if (permission?.allowed !== true) return { run: false, reason: "permission_gate_blocked" };
  const next = typeof nextRunAt === "number" ? nextRunAt : Date.parse(nextRunAt);
  if (!Number.isFinite(next) || next > now) return { run: false, reason: "not_due" };
  return { run: true, reason: "permitted_task_due" };
}
