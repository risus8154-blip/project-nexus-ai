import { OPENROUTER_FREE_MODELS, extractOpenRouterText, parseOpenRouterResponse, sanitizeProviderDiagnostic } from "./worker-runner-safety.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("worker runner uses only OpenRouter free routes", () => {
  assert(OPENROUTER_FREE_MODELS.length > 0, "Free-model list must not be empty.");
  assert(OPENROUTER_FREE_MODELS[0] === "baidu/ernie-5.5-flash-preview:free", "Current fast free model must be tried first.");
  assert(!OPENROUTER_FREE_MODELS.some(model => model.startsWith("inclusionai/")), "Retired InclusionAI model must not be used.");
  assert(!OPENROUTER_FREE_MODELS.some(model => model.startsWith("google/gemma-4-31b")), "Rate-limited Gemma model must not be attempted.");
  assert(OPENROUTER_FREE_MODELS[1] === "nvidia/nemotron-3.5-super-vl:free", "Use the current NVIDIA free fallback.");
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
