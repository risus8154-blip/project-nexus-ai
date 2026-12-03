import { OPENROUTER_FREE_MODELS, sanitizeProviderDiagnostic } from "./nexus-worker-runner-safety.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("worker runner uses only OpenRouter free routes", () => {
  assert(OPENROUTER_FREE_MODELS.length > 0, "Free-model list must not be empty.");
  for (const model of OPENROUTER_FREE_MODELS) {
    assert(
      model === "openrouter/free" || model.endsWith(":free"),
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
