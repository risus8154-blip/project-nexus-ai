import { OPENROUTER_FREE_MODELS, OpenRouterRateLimitError, extractOpenRouterText, parseOpenRouterResponse, sanitizeProviderDiagnostic } from "./worker-runner-safety.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("worker runner uses only OpenRouter free routes", () => {
  assert(OPENROUTER_FREE_MODELS.length === 2, "Use one free router and one explicit free fallback.");
  assert(OPENROUTER_FREE_MODELS[0] === "openrouter/free", "The dynamic free router must be tried first.");
  assert(OPENROUTER_FREE_MODELS[1] === "baidu/ernie-5.5-flash-preview:free", "Keep one explicit free fallback.");
  for (const model of OPENROUTER_FREE_MODELS) {
    assert(model === "openrouter/free" || model.endsWith(":free"), "Non-free model is not allowed: " + model);
  }
  assert(!OPENROUTER_FREE_MODELS.some(model => model.startsWith("nvidia/nemotron-3.5-super-vl")), "The timed-out fallback must not be retried.");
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


Deno.test("OpenRouter response parser reads a valid text response", async () => {
  const response = new Response(JSON.stringify({
    model: "nvidia/nemotron-3-ultra-550b-a55b:free",
    choices: [{ message: { content: "Evidence-based answer." } }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  const parsed = await parseOpenRouterResponse(
    response,
    "nvidia/nemotron-3-ultra-550b-a55b:free",
  );
  assert(parsed.answer === "Evidence-based answer.", "Answer was not extracted.");
  assert(parsed.model.endsWith(":free"), "Free model identity was not preserved.");
});

Deno.test("OpenRouter response parser accepts text-block content", async () => {
  const response = new Response(JSON.stringify({
    model: "google/gemma-4-31b-it:free",
    choices: [{ message: { content: [
      { type: "text", text: "Official source one." },
      { type: "text", text: "Official source two." },
    ] } }],
  }), { status: 200 });
  const parsed = await parseOpenRouterResponse(response, "fallback");
  assert(parsed.answer === "Official source one.\nOfficial source two.", "Text blocks were not joined.");
});

Deno.test("OpenRouter invalid JSON and HTTP errors are bounded and redacted", async () => {
  const invalid = await parseOpenRouterResponse(
    new Response("not-json", { status: 200 }),
    "fallback",
  ).catch(error => error);
  assert(invalid instanceof Error, "Invalid JSON should reject.");
  assert(invalid.message.length <= 260, "Invalid JSON diagnostic must be bounded.");

  const httpError = await parseOpenRouterResponse(
    new Response(JSON.stringify({ error: { message: "api_key=super-secret-value" } }), { status: 429 }),
    "fallback",
    "super-secret-value",
  ).catch(error => error);
  assert(httpError instanceof Error, "HTTP error should reject.");
  assert(!httpError.message.includes("super-secret-value"), "API key leaked from HTTP diagnostics.");
  assert(httpError.message.includes("[redacted]"), "HTTP error redaction marker is missing.");
});

Deno.test("OpenRouter response body timeout is converted to a safe per-model error", async () => {
  const response = new Response("ignored", { status: 200 });
  Object.defineProperty(response, "text", {
    value: async () => {
      throw new Error("Signal timed out.");
    },
  });
  const error = await parseOpenRouterResponse(response, "fallback")
    .catch(value => value);
  assert(error instanceof Error, "Body timeout should reject as an error.");
  assert(error.message.includes("response body could not be read"), "Body timeout should be diagnosed.");
});


Deno.test("OpenRouter empty response exposes only safe generation metadata", async () => {
  const response = new Response(JSON.stringify({
    choices: [{
      finish_reason: "length",
      message: {
        content: "",
        reasoning: "This must never be copied into logs.",
      },
    }],
    usage: {
      completion_tokens: 1400,
      completion_tokens_details: { reasoning_tokens: 1380 },
    },
  }), { status: 200 });
  const error = await parseOpenRouterResponse(response, "fallback")
    .catch(value => value);
  assert(error instanceof Error, "Empty output must reject.");
  assert(error.message.includes("finish_reason=length"), "Finish reason is missing.");
  assert(error.message.includes("reasoning_only=true"), "Reasoning-only state is missing.");
  assert(error.message.includes("reasoning_tokens=1380"), "Reasoning token count is missing.");
  assert(!error.message.includes("This must never"), "Private reasoning content leaked.");
});


Deno.test("OpenRouter 429 becomes a typed rate-limit error with bounded Retry-After", async () => {
  const response = new Response(
    JSON.stringify({ error: { message: "Too many requests api_key=must-not-leak" } }),
    { status: 429, headers: { "Retry-After": "120" } },
  );
  const error = await parseOpenRouterResponse(response, "openrouter/free", "must-not-leak")
    .catch(value => value);
  assert(error instanceof OpenRouterRateLimitError, "429 should produce a typed backoff error.");
  assert(error.retryAfterSeconds === 120, "Retry-After header should be respected.");
  assert(!error.message.includes("must-not-leak"), "Credential leaked in rate-limit diagnostic.");
});

Deno.test("OpenRouter 429 backoff defaults safely and caps excessively large headers", async () => {
  const defaultError = await parseOpenRouterResponse(
    new Response("{}", { status: 429 }),
    "openrouter/free",
  ).catch(value => value);
  assert(defaultError instanceof OpenRouterRateLimitError, "Missing Retry-After should still be typed.");
  assert(defaultError.retryAfterSeconds === 900, "Missing Retry-After should default to 15 minutes.");

  const cappedError = await parseOpenRouterResponse(
    new Response("{}", { status: 429, headers: { "Retry-After": "999999" } }),
    "openrouter/free",
  ).catch(value => value);
  assert(cappedError instanceof OpenRouterRateLimitError, "Large Retry-After should remain typed.");
  assert(cappedError.retryAfterSeconds === 21600, "Retry-After must be capped at six hours.");
});
