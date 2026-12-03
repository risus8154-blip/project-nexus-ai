import { OPENROUTER_FREE_MODELS, extractOpenRouterText, sanitizeProviderDiagnostic } from "./worker-runner-safety.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("worker runner uses only OpenRouter free routes", () => {
  assert(OPENROUTER_FREE_MODELS.length > 0, "Free-model list must not be empty.");
  assert(OPENROUTER_FREE_MODELS[0] === "nvidia/nemotron-3-ultra-550b-a55b:free", "Previously working free model must be tried first.");
  assert(!OPENROUTER_FREE_MODELS.some(model => model.startsWith("inclusionai/")), "Retired InclusionAI model must not be used.");
  assert(OPENROUTER_FREE_MODELS.length === 2, "Only two fast, known free providers may be attempted per Edge Function run.");
  for (const model of OPENROUTER_FREE_MODELS) {
    assert(
      model.endsWith(":free"),
      "Non-free model is not allowed: " + model,
    );
  }
});

Deno.test("provider diagnostics redact exact API keys and common credential formats", () => {
  const result = sanitizeProviderDiagnostic(
    "Failure Bearer bearer-secret api_key=abc123 sk-or-v1-abcdef012345 token=token-secret exact-secret-value",
    "exact-secret-value",
  );
  assert(!result.includes("bearer-secret"), "Bearer token leaked.");
  assert(!result.includes("abc123"), "API key leaked.");
  assert(!result.includes("sk-or-v1-abcdef012345"), "OpenRouter key leaked.");
  assert(!result.includes("token-secret"), "Token leaked.");
  assert(!result.includes("exact-secret-value"), "Exact configured key leaked.");
});

Deno.test("provider diagnostics remove control characters and limit length", () => {
  const result = sanitizeProviderDiagnostic("line one\nline two\t" + "x".repeat(400), "");
  assert(!/[\r\n\t]/.test(result), "Control characters remain.");
  assert(result.length <= 240, "Diagnostic exceeds its maximum length.");
});

Deno.test("provider diagnostics handle unknown error values", () => {
  assert(sanitizeProviderDiagnostic(null) === "Unknown provider error", "Null error fallback is incorrect.");
});

Deno.test("OpenRouter text extraction accepts string and text-block responses", () => {
  assert(extractOpenRouterText("  visible answer  ") === "visible answer", "String content was not normalized.");
  const result = extractOpenRouterText([
    { type: "text", text: "first block" },
    { type: "text", text: "second block" },
  ]);
  assert(result === "first block\nsecond block", "Text blocks were not joined safely.");
});

Deno.test("OpenRouter text extraction refuses reasoning-only or unknown content", () => {
  assert(extractOpenRouterText(null) === "", "Null content must be empty.");
  assert(extractOpenRouterText([{ type: "reasoning", reasoning: "private reasoning" }]) === "", "Reasoning-only content must not be used as the user-facing answer.");
});
