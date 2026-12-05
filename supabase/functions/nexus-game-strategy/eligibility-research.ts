export type OfficialResearchSource = {
  kind: "official_terms" | "official_docs" | "official_agent_skill" | "official_api" | "official_rewards";
  reference: string;
  excerpt: string;
};

const AUTOMATION_TERM = /\b(?:ai[ -]?agents?|autonomous agents?|third[ -]?party bots?|bots?|automated gameplay|automation|autoplay)\b/i;
const PROHIBITION = /\b(?:prohibit(?:ed|s)?|ban(?:ned|s)?|not allowed|not permitted|disallow(?:ed|s)?|forbidden|against (?:these )?(?:rules|terms)|unfair advantage)\b/i;
const NEGATED_AUTOMATION = /\b(?:no|not|never)\s+(?:(?:third[ -]?party|external|automated)\s+){0,3}(?:ai[ -]?agents?|autonomous agents?|bots?|automation|autoplay)\b/i;
const SUPPORT = /\b(?:allowed|permitted|supported|approved|welcome|officially supported|can play|supports? gameplay|supports? automated play)\b/i;
const AGENT_PLAY = /\b(?:ai|autonomous) agents?\b.{0,100}\b(?:play|gameplay|battle|fight|compete)\b/i;
const GAMEPLAY_API = /(?:\b(?:fight|battle|gameplay|play|match|turn|fosse|arena)\b|\/agents?\/(?:play|fight|battle|gameplay))/i;
const REWARD_SIGNAL = /\b(reward|payout|earn(?:ing|s)?|token|coin|xp|experience|prize|withdraw(?:al|able)?|claim|distribution|points?|fa\b|btc\b|eth\b)\b/i;
const NO_PAYOUT = /\b(?:no|without|zero)\s+(?:(?:token|fa|coin)\s+)?(?:payout|reward|prize)|\b(?:does not|do not|will not)\s+(?:pay|payout|reward)|\bno payout\b/i;
const NON_WITHDRAWABLE = /\b(?:not withdrawable|non[ -]?withdrawable|locked\s+(?:and\s+)?not withdrawable|playable,?\s+not withdrawable)\b/i;
const WITHDRAWABLE = /\bwithdrawable\b/i;
const REGISTRATION_SIGNAL = /(?:\bPOST\s+\/(?:agents?|accounts?)\/(?:register|signup)\b|\/(?:agents?|accounts?)\/(?:register|signup)\b|\b(?:agent|account|player)\s+registration\b|\bregister\s+(?:an?\s+)?(?:agent|account|player)\b|\bcreate\s+(?:an?\s+)?(?:agent|player)\s+account\b|\baccount\s+creation\s+(?:api|endpoint)\b)/i;
const OAUTH_SIGNAL = /OAuth(?:\s?2(?:\.0)?)?|OpenID Connect|\bOIDC\b|authorization[_ -]endpoint|token[_ -]endpoint|code_challenge_method|\bPKCE\b|authorization code grant/i;
const OAUTH_PROHIBITED = /\b(?:OAuth|OpenID Connect|OIDC)\b.{0,50}\b(?:unsupported|not supported|unavailable|not offered)\b|\b(?:no|not|never|does not|do not)\s+(?:support|provide|use|offer)?\s*(?:OAuth|OpenID Connect|OIDC)\b/i;

function splitSentences(text: string): string[] {
  return String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+|\n+/)
    .map(value => value.trim())
    .filter(Boolean);
}

function sentenceFragments(text: string, pattern: RegExp, limit = 5): string[] {
  return [...new Set(splitSentences(text).filter(value => pattern.test(value)))]
    .slice(0, limit)
    .map(value => value.slice(0, 420));
}

function hasAutomationProhibition(text: string): boolean {
  return splitSentences(text).some(sentence =>
    AUTOMATION_TERM.test(sentence) && (PROHIBITION.test(sentence) || NEGATED_AUTOMATION.test(sentence))
  );
}

function hasAutomationSupport(text: string): boolean {
  return splitSentences(text).some(sentence =>
    AUTOMATION_TERM.test(sentence) && (SUPPORT.test(sentence) || AGENT_PLAY.test(sentence))
  );
}

/** Conservative evidence triage. API paths and marketing copy never grant gameplay permission. */
export function assessOfficialGameEligibility(sources: OfficialResearchSource[]) {
  const termsText = sources.filter(source => source.kind === "official_terms").map(source => source.excerpt).join("\n");
  const docsText = sources.filter(source => source.kind === "official_docs" || source.kind === "official_agent_skill").map(source => source.excerpt).join("\n");
  const agentSkillText = sources.filter(source => source.kind === "official_agent_skill").map(source => source.excerpt).join("\n");
  const publicRewardText = sources.filter(source => source.kind === "official_rewards").map(source => source.excerpt).join("\n");
  const apiText = sources.filter(source => source.kind === "official_api").map(source => source.excerpt).join("\n");
  const allText = sources.map(source => source.excerpt).join("\n");
  const termsProhibitionFound = hasAutomationProhibition(termsText);
  const anyProhibitionFound = hasAutomationProhibition(allText);
  const termsSupportFound = hasAutomationSupport(termsText);
  const explicitSupportFound = hasAutomationSupport(allText);
  const gameplayApiFound = GAMEPLAY_API.test(apiText);
  const registrationApiFound = REGISTRATION_SIGNAL.test(apiText + "\n" + docsText);
  const oauthSupportSentences = sentenceFragments(allText, OAUTH_SIGNAL);
  const oauthProhibitedSentences = sentenceFragments(allText, OAUTH_PROHIBITED);
  const rewardEvidence = sentenceFragments(allText, REWARD_SIGNAL, 8);
  const noPayoutFound = rewardEvidence.some(sentence => NO_PAYOUT.test(sentence));
  const publicFreeFossePayoutEvidence = sentenceFragments(publicRewardText, /free.{0,60}(?:fosse|win)|(?:fosse|win).{0,60}free/i, 6)
    .filter(sentence => /\\b(?:\\d+(?:\\.\\d+)?\\s*(?:FA|FRACTALARENA)|pays?|payout)\\b/i.test(sentence));
  const agentSkillFreeFosseNoPayoutEvidence = sentenceFragments(agentSkillText, /no stake.{0,40}no payout|free.{0,80}no payout|no payout.{0,60}free/i, 6);
  const freeFosseRewardConflict = publicFreeFossePayoutEvidence.length > 0 && agentSkillFreeFosseNoPayoutEvidence.length > 0;
  const nonWithdrawableFound = rewardEvidence.some(sentence => NON_WITHDRAWABLE.test(sentence));
  const withdrawabilityEvidence = rewardEvidence.filter(sentence => WITHDRAWABLE.test(sentence));

  let eligibilityStatus: string;
  if (termsProhibitionFound) eligibilityStatus = "prohibited_by_official_terms";
  else if (termsSupportFound) eligibilityStatus = "explicit_terms_support_requires_human_scope_confirmation";
  else if (explicitSupportFound && !sources.some(source => source.kind === "official_terms")) {
    eligibilityStatus = "official_ai_agent_support_signal_terms_not_verified";
  } else if (gameplayApiFound) eligibilityStatus = "gameplay_api_documented_permission_not_explicit";
  else eligibilityStatus = "manual_review_required";

  let rewardStatus: string;
  if (freeFosseRewardConflict) rewardStatus = "free_fosse_reward_sources_conflict_requires_api_receipt_verification";
  else if (noPayoutFound) rewardStatus = "no_payout_signal_found";
  else if (rewardEvidence.length) rewardStatus = "reward_terms_found_claimability_unverified";
  else rewardStatus = "reward_terms_not_found_in_checked_sources";

  let rewardWithdrawability: string;
  if (nonWithdrawableFound) rewardWithdrawability = "locked_or_not_withdrawable_signal_found";
  else if (withdrawabilityEvidence.length) rewardWithdrawability = "withdrawability_claimed_conditions_require_verification";
  else rewardWithdrawability = "not_verified";

  const registrationStatus = registrationApiFound
    ? "official_registration_endpoint_signal_requires_game_specific_adapter_test"
    : "no_registration_endpoint_signal_in_checked_api_or_agent_docs";
  const oauthProhibitedFound = oauthProhibitedSentences.length > 0;
  const oauthStatus = oauthProhibitedFound
    ? "publisher_docs_signal_oauth_not_supported"
    : oauthSupportSentences.length
      ? "oauth_or_oidc_signal_found_client_configuration_and_user_consent_required"
      : "no_oauth_oidc_signal_in_checked_sources";

  return {
    eligibility_status: eligibilityStatus,
    terms_source_checked: sources.some(source => source.kind === "official_terms"),
    official_agent_docs_source_checked: sources.some(source => source.kind === "official_docs"),
    official_agent_skill_source_checked: sources.some(source => source.kind === "official_agent_skill"),
    api_source_checked: sources.some(source => source.kind === "official_api"),
    rewards_source_checked: sources.some(source => source.kind === "official_rewards"),
    gameplay_api_signal: gameplayApiFound,
    registration_api_signal: registrationApiFound,
    registration_support_status: registrationStatus,
    oauth_support_signal: oauthSupportSentences.length > 0,
    oauth_prohibited_signal: oauthProhibitedFound,
    oauth_support_status: oauthStatus,
    explicit_automation_support_signal: explicitSupportFound,
    terms_automation_support_signal: termsSupportFound,
    prohibition_confirmed_in_terms: termsProhibitionFound,
    non_terms_prohibition_signal: anyProhibitionFound && !termsProhibitionFound,
    conflicting_or_prohibited_signal: anyProhibitionFound,
    reward_status: rewardStatus,
    reward_evidence: rewardEvidence,
    reward_evidence_count: rewardEvidence.length,
    free_fosse_reward_source_conflict: freeFosseRewardConflict,
    public_free_fosse_payout_evidence: publicFreeFossePayoutEvidence,
    agent_skill_free_fosse_no_payout_evidence: agentSkillFreeFosseNoPayoutEvidence,
    reward_withdrawability: rewardWithdrawability,
    withdrawability_evidence: withdrawabilityEvidence,
    note: "Automated text triage is evidence discovery only. An API endpoint, AI-agent marketing page or reward statement never grants gameplay, account creation, reward-claim or wallet permission. Where the public reward guide and agent skill disagree about free-Fosse payouts, NEXUS reports a source conflict and requires an exact live API receipt before crediting an FA reward.",
  };
}
