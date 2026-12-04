import { validateGameAdapterManifest } from "./nexus-game-agent-manifest.mjs";
import { evaluateGameAction } from "./nexus-game-agent-policy.mjs";

const READ_ONLY = new Set(["read_public_profile", "read_account_status"]);
function denied(reason) { return { allowed: false, reason }; }

/** Authorizes adapter selection without executing adapter code. */
export function authorizeGameAdapter({ manifest, adapter, action, gameMode, gameAction, approvals = {}, now = Date.now() } = {}) {
  if (!manifest || !manifest.adapter || !adapter || typeof adapter !== "object") return denied("adapter_or_manifest_missing");
  if (adapter.id !== manifest.adapter.id || adapter.version !== manifest.adapter.version) return denied("adapter_identity_mismatch");
  if (manifest.adapter.certified !== true || typeof manifest.adapter.entrypoint !== "string" ||
      !/^[a-zA-Z0-9._/-]+$/.test(manifest.adapter.entrypoint) ||
      manifest.adapter.entrypoint.includes("..") || manifest.adapter.entrypoint.startsWith("/")) {
    return denied("adapter_not_certified_or_entrypoint_invalid");
  }
  try { validateGameAdapterManifest(manifest, { now }); } catch { return denied("manifest_or_official_evidence_invalid"); }

  const evidenceBase = { source: "official_api_docs", observedAt: "", gameId: manifest.gameId, officialInterface: true, documentedPermission: true };
  let evidence = null;
  let selectedMode = null;
  if (READ_ONLY.has(action)) {
    if (!manifest.capabilities.readOnly.includes(action)) return denied("read_only_capability_not_declared");
    evidence = manifest.evidence.find(item => Date.parse(item.observedAt) <= now &&
      now - Date.parse(item.observedAt) <= 30 * 86400000 && (!item.expiresAt || Date.parse(item.expiresAt) > now));
    if (!evidence) return denied("current_official_evidence_required");
    evidence = { ...evidenceBase, ...evidence, readOnlyAllowed: true };
  } else if (action === "account_registration") {
    if (manifest.authentication.officialRegistrationApi !== true ||
        !manifest.authentication.methods.some(method => method === "official_oauth_pkce" || method === "documented_account_linking")) {
      return denied("official_registration_api_required");
    }
    evidence = manifest.evidence.find(item => ["official_api_docs", "official_developer_docs"].includes(item.source));
    if (!evidence) return denied("official_registration_evidence_required");
    evidence = { ...evidenceBase, ...evidence, officialRegistrationApi: true };
  } else if (action === "gameplay") {
    if (typeof gameMode !== "string" || !gameMode.trim() || typeof gameAction !== "string" ||
        !/^[a-z][a-z0-9_]{1,60}$/.test(gameAction)) return denied("exact_mode_and_action_required");
    selectedMode = manifest.capabilities.gameplayModes.find(item => item.mode === gameMode);
    if (!selectedMode || !selectedMode.permittedActions.includes(gameAction)) return denied("game_mode_or_action_not_explicitly_permitted");
    evidence = manifest.evidence.find(item => item.sha256 === selectedMode.evidenceSha256);
    if (!evidence) return denied("mode_permission_evidence_hash_mismatch");
    evidence = { ...evidenceBase, ...evidence, mode: gameMode, modePermitted: true, gameplayActionPermitted: true };
  } else return denied("unsupported_action");

  const decision = evaluateGameAction({ action, evidence, approvals, now });
  if (!decision.allowed) return denied(decision.reason);
  return {
    allowed: true, reason: decision.reason, adapterId: manifest.adapter.id,
    adapterVersion: manifest.adapter.version, entrypoint: manifest.adapter.entrypoint,
    action, mode: selectedMode?.mode, permittedGameAction: selectedMode ? gameAction : undefined,
  };
}
