import test from "node:test";
import assert from "node:assert/strict";
import worker, { handleChatCompletions } from "../worker/index.js";

const env = {
  SUPABASE_URL: "https://wqhtyceefghgubfagcym.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_public_key",
};
const jwt = `eyJhbGciOiJIUzI1NiJ9.${"p".repeat(48)}.${"s".repeat(48)}`;

function request(body, headers = {}, url = "https://project-nexus-ai.example.workers.dev/v1/chat/completions") {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${jwt}`, ...headers },
    body: JSON.stringify(body),
  });
}

test("requires a signed-in Supabase JWT before calling the AI Engine", async () => {
  let called = false;
  const req = new Request("https://project-nexus-ai.example.workers.dev/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
  });
  const response = await handleChatCompletions(req, env, async () => { called = true; });
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("converts OpenAI chat messages to authenticated NEXUS AI Engine requests", async () => {
  let upstreamUrl = "";
  let upstreamInit;
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [
      { role: "system", content: "Be concise." },
      { role: "user", content: "Hello NEXUS" },
    ],
  }), env, async (url, init) => {
    upstreamUrl = String(url);
    upstreamInit = init;
    return Response.json({ success: true, answer: "Hello from NEXUS", provider: "test", model: "test-free-model" });
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamUrl, "https://wqhtyceefghgubfagcym.supabase.co/functions/v1/nexus-ai-engine");
  assert.equal(upstreamInit.headers.authorization, `Bearer ${jwt}`);
  assert.equal(upstreamInit.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
  assert.deepEqual(JSON.parse(upstreamInit.body), {
    prompt: "SYSTEM: Be concise.\n\nUSER: Hello NEXUS",
    free_only: true,
  });
  const result = await response.json();
  assert.equal(result.object, "chat.completion");
  assert.equal(result.model, "nexus/free");
  assert.equal(result.choices[0].message.content, "Hello from NEXUS");
  assert.equal(result.provider, "test");
  assert.equal(result.provider_model, "test-free-model");
  assert.equal(response.headers.get("x-nexus-provider"), "test");
  assert.equal(response.headers.get("x-nexus-provider-model"), "test-free-model");
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("rejects unsupported paid/arbitrary model names", async () => {
  const response = await handleChatCompletions(request({
    model: "gpt-expensive-model",
    messages: [{ role: "user", content: "hello" }],
  }), env, async () => { throw new Error("must not call upstream"); });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "model_not_found");
});

test("rejects client-defined tools and streaming to preserve NEXUS tool policy", async () => {
  const tools = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "hello" }],
    tools: [{ type: "function", function: { name: "unsafe" } }],
  }), env);
  assert.equal(tools.status, 400);

  const streaming = await handleChatCompletions(request({
    model: "nexus/free",
    stream: true,
    messages: [{ role: "user", content: "hello" }],
  }), env);
  assert.equal(streaming.status, 400);
});

test("rejects cross-origin browser requests", async () => {
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "hello" }],
  }, { origin: "https://attacker.example" }), env);
  assert.equal(response.status, 403);
});

test("validates request size and message shape", async () => {
  const invalid = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "tool", content: "not allowed" }],
  }), env);
  assert.equal(invalid.status, 400);
});

test("does not leak upstream failures as successful completions", async () => {
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "hello" }],
  }), env, async () => Response.json({ success: false, error: "Free provider capacity busy" }, { status: 503 }));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.message, "Free provider capacity busy");
});

test("static NEXUS site routes continue through the assets binding", async () => {
  let assetRequest;
  const response = await worker.fetch(
    new Request("https://project-nexus-ai.example.workers.dev/"),
    { ASSETS: { fetch: async (req) => { assetRequest = req; return new Response("site", { status: 200 }); } } },
  );
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "site");
  assert.equal(assetRequest.url, "https://project-nexus-ai.example.workers.dev/");
});


test("uses the independent Cloudflare Workers AI free tier only when NEXUS has no free provider", async () => {
  let model = "";
  const envWithAI = {
    ...env,
    AI: {
      run: async (selectedModel, options) => {
        model = selectedModel;
        assert.equal(options.max_tokens, 900);
        assert.equal(options.messages[0].role, "system");
        assert.match(options.messages[0].content, /no access to user accounts/i);
        assert.equal(options.messages[1].content, "USER: use the free fallback");
        return { response: "Cloudflare free fallback response" };
      },
    },
  };
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "use the free fallback" }],
  }), envWithAI, async () => Response.json({
    success: false,
    error: "No verified free AI provider is currently available. Paid and unverified fallbacks are disabled.",
  }, { status: 503 }));

  assert.equal(response.status, 200);
  assert.equal(model, "@cf/zai-org/glm-4.7-flash");
  const data = await response.json();
  assert.equal(data.provider, "Cloudflare Workers AI");
  assert.equal(data.provider_model, "@cf/zai-org/glm-4.7-flash");
  assert.equal(data.choices[0].message.content, "Cloudflare free fallback response");
  assert.equal(response.headers.get("x-nexus-provider"), "Cloudflare Workers AI");
  assert.equal(response.headers.get("x-nexus-provider-model"), "@cf/zai-org/glm-4.7-flash");
});

test("never invokes Cloudflare fallback after a provider may have executed a tool", async () => {
  let called = false;
  const envWithAI = {
    ...env,
    AI: { run: async () => { called = true; return { response: "unsafe retry" }; } },
  };
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "do a task" }],
  }), envWithAI, async () => Response.json({
    success: false,
    error: "Provider failed after a tool action.",
  }, { status: 502 }));
  assert.equal(response.status, 502);
  assert.equal(called, false);
});

test("does not use Cloudflare fallback for auth, validation, or unrelated provider errors", async () => {
  let called = false;
  const envWithAI = {
    ...env,
    AI: { run: async () => { called = true; return { response: "should not run" }; } },
  };
  const response = await handleChatCompletions(request({
    model: "nexus/free",
    messages: [{ role: "user", content: "hello" }],
  }), envWithAI, async () => Response.json({
    success: false,
    error: "OpenRouter request rejected",
  }, { status: 503 }));
  assert.equal(response.status, 503);
  assert.equal(called, false);
});

test("fails closed when Cloudflare free fallback quota or capacity is exhausted", async () => {
  let fallbackCalls = 0;
  const envWithAI = { ...env, AI: { run: async () => { fallbackCalls += 1; throw new Error("Workers AI daily free allocation exhausted"); } } };
  const response = await handleChatCompletions(request({ model: "nexus/free", messages: [{ role: "user", content: "verify free-only quota behavior" }] }), envWithAI, async () => Response.json({ success: false, error: "No verified free AI provider is currently available. Paid and unverified fallbacks are disabled." }, { status: 503 }));
  assert.equal(fallbackCalls, 1);
  assert.equal(response.status, 503);
  const data = await response.json();
  assert.match(data.error.message, /No verified free AI provider/i);
  assert.equal(data.provider, undefined);
});
