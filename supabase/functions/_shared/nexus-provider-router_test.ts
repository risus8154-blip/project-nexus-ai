import {
  isRetryableProviderStatus,
  listConfiguredCompatibleProviders,
  requestCompatibleProvider,
} from "./nexus-provider-router.ts";

Deno.test("provider list stays empty unless key, model and tool opt-in are configured", () => {
  const empty = listConfiguredCompatibleProviders({});
  if (empty.length !== 0) throw new Error("Expected no providers without credentials/config");
  const missingOptIn = listConfiguredCompatibleProviders({
    GROQ_API_KEY: "test-key",
    GROQ_MODEL: "test-model",
  });
  if (missingOptIn.length !== 0) throw new Error("Provider activated without explicit tool compatibility opt-in");
});

Deno.test("provider list returns only configured allowlisted adapters", () => {
  const configured = listConfiguredCompatibleProviders({
    GROQ_API_KEY: "test-key",
    GROQ_MODEL: "test-model",
    GROQ_TOOLS_ENABLED: "true",
    UNKNOWN_API_KEY: "must-not-be-read",
  });
  if (configured.length !== 1 || configured[0].id !== "groq") {
    throw new Error("Expected only explicitly configured Groq adapter");
  }
  if (configured[0].endpoint !== "https://api.groq.com/openai/v1/chat/completions") {
    throw new Error("Unexpected provider endpoint");
  }
});

Deno.test("request sends bearer key and configured model to fixed provider endpoint", async () => {
  const provider = listConfiguredCompatibleProviders({
    CEREBRAS_API_KEY: "secret-test",
    CEREBRAS_MODEL: "test-model",
    CEREBRAS_TOOLS_ENABLED: "true",
  })[0];
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const fakeFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const result = await requestCompatibleProvider(provider, { messages: [{ role: "user", content: "hello" }] }, fakeFetch);
  if (capturedUrl !== provider.endpoint) throw new Error("Request escaped fixed allowlisted endpoint");
  const headers = new Headers(capturedInit?.headers);
  if (headers.get("Authorization") !== "Bearer secret-test") throw new Error("Bearer credential header missing");
  const body = JSON.parse(String(capturedInit?.body));
  if (body.model !== "test-model") throw new Error("Configured model was not sent");
  if (result.provider !== "Cerebras") throw new Error("Provider metadata missing");
});

Deno.test("retryable provider status classification", () => {
  for (const status of [404, 408, 409, 425, 429, 500, 503]) {
    if (!isRetryableProviderStatus(status)) throw new Error(`Expected retryable status ${status}`);
  }
  for (const status of [400, 401, 403, 422]) {
    if (isRetryableProviderStatus(status)) throw new Error(`Unexpected retryable status ${status}`);
  }
});
