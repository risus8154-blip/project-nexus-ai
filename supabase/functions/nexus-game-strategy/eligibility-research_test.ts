import { assertEquals, assert } from "jsr:@std/assert@1";
import { assessOfficialGameEligibility } from "./eligibility-research.ts";

Deno.test("explicit Terms prohibition takes priority over an API endpoint", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/terms", excerpt: "Third-party bots are not allowed." },
    { kind: "official_api", reference: "https://game.example/api", excerpt: "POST /agents/fight starts a battle." },
  ]);
  assertEquals(result.eligibility_status, "prohibited_or_conflicting_policy");
});

Deno.test("a gameplay API is not silently treated as permission", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/terms", excerpt: "These are the game terms." },
    { kind: "official_api", reference: "https://game.example/api", excerpt: "POST /agents/fight starts a battle." },
  ]);
  assertEquals(result.eligibility_status, "gameplay_api_documented_permission_not_explicit");
});

Deno.test("reward wording is surfaced but claimability remains unverified", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/terms", excerpt: "Daily XP rewards are available; token payout is not guaranteed." },
  ]);
  assertEquals(result.reward_status, "reward_terms_found_claimability_unverified");
  assertEquals(result.reward_withdrawability, "not_verified");
  assert(result.reward_evidence.length > 0);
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
  assertEquals(result.oauth_support_status, "oauth_or_oidc_signal_found_client_configuration_and_consent_required");
});

Deno.test("explicit absence of OAuth support is reported", () => {
  const result = assessOfficialGameEligibility([
    { kind: "official_docs", reference: "https://game.example/faq", excerpt: "OAuth is not supported." },
  ]);
  assertEquals(result.oauth_prohibited_signal, true);
  assertEquals(result.oauth_support_status, "publisher_docs_signal_oauth_not_supported");
});

