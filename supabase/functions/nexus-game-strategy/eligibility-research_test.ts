import { assertEquals, assert } from "jsr:@std/assert@1";
import { assessOfficialGameEligibility } from "./eligibility-research.ts";

Deno.test("explicit formal Terms prohibition takes priority over an API endpoint", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_terms", reference: "https://game.example/terms", excerpt: "Third-party bots are not allowed." },
    { kind: "official_api", reference: "https://game.example/api", excerpt: "POST /agents/fight starts a battle." },
  ]);
  assertEquals(result.eligibility_status, "prohibited_by_official_terms");
  assertEquals(result.prohibition_confirmed_in_terms, true);
});

Deno.test("an API gameplay path is not silently treated as permission", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_terms", reference: "https://game.example/terms", excerpt: "These are the game terms." },
    { kind: "official_api", reference: "https://game.example/api", excerpt: "POST /agents/fight starts a battle." },
  ]);
  assertEquals(result.eligibility_status, "gameplay_api_documented_permission_not_explicit");
});

Deno.test("AI-agent marketing docs are not mislabelled as formal Terms", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/ai-agents", excerpt: "AI agents play the game autonomously through the official REST API. No human in the loop." },
    { kind: "official_api", reference: "https://game.example/openapi.yaml", excerpt: "POST /agents/register and POST /agents/fight are documented." },
  ]);
  assertEquals(result.terms_source_checked, false);
  assertEquals(result.prohibition_confirmed_in_terms, false);
  assertEquals(result.eligibility_status, "official_ai_agent_support_signal_terms_not_verified");
  assertEquals(result.explicit_automation_support_signal, true);
  assertEquals(result.registration_api_signal, true);
});

Deno.test("unrelated 'no human in the loop' wording never becomes a no-payout signal", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/ai-agents", excerpt: "No human in the loop. AI agents play autonomously through the official game API." },
  ]);
  assertEquals(result.reward_status, "reward_terms_not_found_in_checked_sources");
  assertEquals(result.conflicting_or_prohibited_signal, false);
});

Deno.test("reward wording is surfaced but claimability remains unverified", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_terms", reference: "https://game.example/terms", excerpt: "Daily XP rewards are available; token payout is not guaranteed." },
  ]);
  assertEquals(result.reward_status, "reward_terms_found_claimability_unverified");
  assertEquals(result.reward_withdrawability, "not_verified");
  assert(result.reward_evidence.length > 0);
});

Deno.test("a free-fight payout statement is collected from official reward docs", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_rewards", reference: "https://game.example/earn", excerpt: "Five fights each day are free in the Fosse. Each free win pays 17 FA." },
  ]);
  assertEquals(result.reward_status, "reward_terms_found_claimability_unverified");
  assertEquals(result.reward_evidence_count, 1);
  assertEquals(result.reward_withdrawability, "not_verified");
});

Deno.test("withdrawability conditions are not treated as unconditional access", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_rewards", reference: "https://game.example/earn", excerpt: "FA becomes withdrawable only after wallet ownership is verified." },
  ]);
  assertEquals(result.reward_withdrawability, "withdrawability_claimed_conditions_require_verification");
});

Deno.test("explicit no-payout wording is limited to the reward sentence", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_rewards", reference: "https://game.example/earn", excerpt: "No human is required in the loop. A free win pays 17 FA." },
  ]);
  assertEquals(result.reward_status, "reward_terms_found_claimability_unverified");
});

Deno.test("missing evidence remains manual review", () => {
  const result = assessOfficialGameEligibility([]);
  assertEquals(result.eligibility_status, "manual_review_required");
  assertEquals(result.reward_status, "reward_terms_not_found_in_checked_sources");
});

Deno.test("official registration endpoint is detected but not auto-enabled", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_api", reference: "https://game.example/openapi", excerpt: "POST /agents/register creates a new agent account." },
  ]);
  assertEquals(result.registration_api_signal, true);
  assertEquals(result.registration_support_status, "official_registration_endpoint_signal_requires_game_specific_adapter_test");
});

Deno.test("OAuth and PKCE documentation is detected but still requires publisher client configuration", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_api", reference: "https://game.example/auth", excerpt: "The OAuth 2.0 authorization endpoint accepts PKCE S256 and returns tokens at the token endpoint." },
  ]);
  assertEquals(result.oauth_support_signal, true);
  assertEquals(result.oauth_support_status, "oauth_or_oidc_signal_found_client_configuration_and_user_consent_required");
});

Deno.test("explicit absence of OAuth support is reported", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/faq", excerpt: "OAuth is not supported." },
  ]);
  assertEquals(result.oauth_prohibited_signal, true);
  assertEquals(result.oauth_support_status, "publisher_docs_signal_oauth_not_supported");
});

Deno.test("publisher reward guide and official agent skill conflict on free Fosse payout", () => {
  const result = assessOfficialGameEligibility([
    {
      kind: "official_rewards",
      reference: "https://fractalarena.com/earn/",
      excerpt: "Five free Fosse fights each day. Each free win pays 17 FA.",
    },
    {
      kind: "official_agent_skill",
      reference: "https://fractal-arena-server-production.up.railway.app/agents/skill",
      excerpt: "Free fights. 5 per UTC day. No stake, no payout. Every win grants 50 XP.",
    },
  ]);
  assertEquals(result.free_fosse_reward_source_conflict, true);
  assertEquals(result.reward_status, "free_fosse_reward_sources_conflict_requires_api_receipt_verification");
  assertEquals(result.public_free_fosse_payout_evidence.length > 0, true);
  assertEquals(result.agent_skill_free_fosse_no_payout_evidence.length > 0, true);
});

Deno.test("agent skill is a distinct evidence source, not a formal Terms page", () => {
  const result = assessOfficialGameEligibility([
    {
      kind: "official_agent_skill",
      reference: "https://fractalarena.com/agents/skill",
      excerpt: "AI agents play autonomously. Free fights have no payout.",
    },
  ]);
  assertEquals(result.terms_source_checked, false);
  assertEquals(result.official_agent_skill_source_checked, true);
  assertEquals(result.prohibition_confirmed_in_terms, false);
});
