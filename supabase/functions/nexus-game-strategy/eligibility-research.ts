export type OfficialResearchSource = {
  kind: "official_docs" | "official_api" | "official_rewards";
  reference: string;
  excerpt: string;
};

const PROHIBITED = /(?:bots?|automation|automated gameplay|third[ -]?party agents?|autonomous agents?|autoplay).{0,100}(?:prohibit(?:ed|s)?|ban(?:ned|s)?|not allowed|not permitted|against (?:the )?(?:rules|terms)|unfair advantage)|(?:no|not|never|prohibit(?:ed|s)?|ban(?:ned|s)?|disallow(?:ed|s)?|forbid(?:den|s)?).{0,70}(?:bots?|automation|automated play|agents?|autoplay)/i;
const EXPLICIT_SUPPORT = /(?:ai[ -]?agents?|autonomous agents?|bots?|automation|automated gameplay|autoplay).{0,100}(?:allowed|permitted|supported|approved|welcome|officially supported)|(?:allowed|permitted|supported|approved|welcome).{0,100}(?:ai[ -]?agents?|autonomous agents?|bots?|automation|automated gameplay|autoplay)/i;
const GAMEPLAY_API = /(?:\b(?:fight|battle|gameplay|play|match|turn|fosse|arena)\b|\/agents?\/(?:play|fight|battle|gameplay))/i;
const REWARD_SIGNAL = /\b(reward|payout|earn(?:ing|s)?|token|coin|xp|experience|prize|withdraw(?:al|able)?|claim|distribution|points?)\b/i;
const NO_PAYOUT = /(?:no|without|zero)\s+(?:token\s+)?(?:payout|reward|prize)|(?:does not|do not|will not)\s+(?:pay|payout|reward)|non[ -]?withdrawable|not withdrawable/i;
const REGISTRATION_SIGNAL = /(?:POST\\s+\\/(?:agents?|accounts?)\\/(?:register|signup)|(?:agent|account|player)\\s+registration|register\\s+(?:an?\\s+)?(?:agent|account|player)|create\\s+(?:an?\\s+)?(?:agent|player)\\s+account|account\\s+creation\\s+(?:api|endpoint))/i;
const OAUTH_SIGNAL = /OAuth(?:\\s?2(?:\\.0)?)?|OpenID Connect|\\bOIDC\\b|authorization[_ -]endpoint|token[_ -]endpoint|code_challenge_method|\\bPKCE\\b|authorization code grant/i;
const OAUTH_PROHIBITED = /(?:no|not|never|does not|do not)\\s+(?:support|provide|use|offer)?\\s*(?:OAuth|OpenID Connect|OIDC)|OAuth.{0,40}(?:unsupported|not supported|unavailable)/i;

function sentenceFragments(text: string, pattern: RegExp, limit = 5): string[] {
  const sentences = String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+|\n+/)
    .map(value => value.trim())
    .filter(value => value && pattern.test(value));
  return [...new Set(sentences)].slice(0, limit).map(value => value.slice(0, 420));
}

/** Conservative evidence triage. A discovered endpoint alone never proves permission. */
export function assessOfficialGameEligibility(sources: OfficialResearchSource[]) {
  const termsText = sources.filter(source => source.kind === "official_docs").map(source => source.excerpt).join("\n");
  const apiText = sources.filter(source => source.kind === "official_api").map(source => source.excerpt).join("\n");
  const allText = sources.map(source => source.excerpt).join("\n");
  const prohibitionFound = PROHIBITED.test(termsText || allText);
  const explicitSupportFound = EXPLICIT_SUPPORT.test(termsText || allText);
  const gameplayApiFound = GAMEPLAY_API.test(apiText);
  const registrationApiFound = REGISTRATION_SIGNAL.test(apiText);
  const oauthSupportFound = OAUTH_SIGNAL.test(allText);
  const oauthProhibitedFound = OAUTH_PROHIBITED.test(allText);
  const rewardEvidence = sentenceFragments(allText, REWARD_SIGNAL);
  const noPayoutFound = NO_PAYOUT.test(allText);

  let eligibilityStatus: string;
  if (prohibitionFound) eligibilityStatus = "prohibited_or_conflicting_policy";
  else if (explicitSupportFound) eligibilityStatus = "explicit_support_signal_requires_human_terms_confirmation";
  else if (gameplayApiFound) eligibilityStatus = "gameplay_api_documented_permission_not_explicit";
  else eligibilityStatus = "manual_review_required";

  let rewardStatus: string;
  if (noPayoutFound) rewardStatus = "no_payout_signal_found";
  else if (rewardEvidence.length) rewardStatus = "reward_terms_found_claimability_unverified";
  else rewardStatus = "reward_terms_not_found_in_checked_sources";

  let registrationStatus = registrationApiFound
    ? "official_registration_endpoint_signal_requires_game_specific_adapter_test"
    : "no_registration_endpoint_signal_in_checked_api_docs";
  let oauthStatus = oauthProhibitedFound
    ? "publisher_docs_signal_oauth_not_supported"
    : oauthSupportFound
      ? "oauth_or_oidc_signal_found_client_configuration_and_consent_required"
      : "no_oauth_oidc_signal_in_checked_sources";

  return {
    eligibility_status: eligibilityStatus,
    terms_source_checked: sources.some(source => source.kind === "official_docs"),
    api_source_checked: sources.some(source => source.kind === "official_api"),
    gameplay_api_signal: gameplayApiFound,
    registration_api_signal: registrationApiFound,
    registration_support_status: registrationStatus,
    oauth_support_signal: oauthSupportFound,
    oauth_prohibited_signal: oauthProhibitedFound,
    oauth_support_status: oauthStatus,
    explicit_automation_support_signal: explicitSupportFound,
    conflicting_or_prohibited_signal: prohibitionFound,
    reward_status: rewardStatus,
    reward_evidence: rewardEvidence,
    reward_withdrawability: "not_verified",
    note: "Automated text triage is evidence discovery only. It never grants account, gameplay, reward-claim or wallet permission; a human must confirm the publisher's current Terms and exact API scope.",
  };
}
