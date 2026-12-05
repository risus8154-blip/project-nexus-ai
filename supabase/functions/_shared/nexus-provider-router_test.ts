import {
  isRetryableProviderStatus,
  listConfiguredCompatibleProviders,
  requestCompatibleProvider,
} from "../nexus-ai-engine/_shared/nexus-provider-router.ts";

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


Deno.test("free-only gateway requires explicit free-only opt-in and a free model id", () => {
  const common = {
    NEXUS_COMPAT_GATEWAY_API_KEY: "gateway-test",
    NEXUS_COMPAT_GATEWAY_MODEL: "provider/model:free",
    NEXUS_COMPAT_GATEWAY_TOOLS_ENABLED: "true",
    NEXUS_COMPAT_GATEWAY_URL: "https://gateway.example/v1/chat/completions",
    NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS: "gateway.example",
  };
  if (listConfiguredCompatibleProviders(common).some((item) => item.id === "nexus_gateway")) {
    throw new Error("Gateway activated without FREE_ONLY opt-in");
  }
  const paid = listConfiguredCompatibleProviders({
    ...common,
    NEXUS_COMPAT_GATEWAY_MODEL: "provider/model",
    NEXUS_COMPAT_GATEWAY_FREE_ONLY: "true",
  });
  if (paid.some((item) => item.id === "nexus_gateway")) throw new Error("Paid/unknown model activated in free-only mode");
});

Deno.test("free-only gateway requires HTTPS and an exact host allowlist", () => {
  const common = {
    NEXUS_COMPAT_GATEWAY_API_KEY: "gateway-test",
    NEXUS_COMPAT_GATEWAY_MODEL: "openrouter/model:free",
    NEXUS_COMPAT_GATEWAY_TOOLS_ENABLED: "true",
    NEXUS_COMPAT_GATEWAY_FREE_ONLY: "true",
  };
  const valid = listConfiguredCompatibleProviders({
    ...common,
    NEXUS_COMPAT_GATEWAY_URL: "https://gateway.example/v1/chat/completions",
    NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS: "gateway.example",
  });
  if (valid.length !== 1 || valid[0].id !== "nexus_gateway") throw new Error("Valid gateway was not enabled");
  const wrongHost = listConfiguredCompatibleProviders({
    ...common,
    NEXUS_COMPAT_GATEWAY_URL: "https://other.example/v1/chat/completions",
    NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS: "gateway.example",
  });
  if (wrongHost.some((item) => item.id === "nexus_gateway")) throw new Error("Unapproved host was accepted");
  const insecure = listConfiguredCompatibleProviders({
    ...common,
    NEXUS_COMPAT_GATEWAY_URL: "http://gateway.example/v1/chat/completions",
    NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS: "gateway.example",
  });
  if (insecure.some((item) => item.id === "nexus_gateway")) throw new Error("HTTP endpoint was accepted");
});

Deno.test("free-only gateway request uses the configured HTTPS endpoint and free model", async () => {
  const provider = listConfiguredCompatibleProviders({
    NEXUS_COMPAT_GATEWAY_API_KEY: "gateway-test",
    NEXUS_COMPAT_GATEWAY_MODEL: "openrouter/model:free",
    NEXUS_COMPAT_GATEWAY_TOOLS_ENABLED: "true",
    NEXUS_COMPAT_GATEWAY_FREE_ONLY: "true",
    NEXUS_COMPAT_GATEWAY_URL: "https://gateway.example/v1/chat/completions",
    NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS: "gateway.example",
  })[0];
  let target = "";
  let init: RequestInit | undefined;
  const fakeFetch: typeof fetch = async (input, request) => {
    target = String(input);
    init = request;
    return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 });
  };
  const result = await requestCompatibleProvider(provider, { messages: [{ role: "user", content: "ping" }] }, fakeFetch);
  if (target !== "https://gateway.example/v1/chat/completions") throw new Error("Unexpected endpoint");
  if (JSON.parse(String(init?.body)).model !== "openrouter/model:free") throw new Error("Free model was not preserved");
  if (result.provider !== "NEXUS Free-Only OpenAI-Compatible Gateway") throw new Error("Provider metadata missing");
});
