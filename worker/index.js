const DEFAULT_MODEL = "nexus/free";
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGES = 40;
const MAX_PROMPT_CHARS = 10_000;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function errorBody(message, type = "invalid_request_error", code = null) {
  return { error: { message, type, param: null, code } };
}

function corsHeaders(origin, requestOrigin) {
  if (!origin || origin !== requestOrigin) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    "vary": "Origin",
  };
}

function messagesToPrompt(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) {
    throw new Error(`messages must contain between 1 and ${MAX_MESSAGES} entries`);
  }
  const allowedRoles = new Set(["system", "developer", "user", "assistant"]);
  const parts = [];
  for (const message of messages) {
    if (!message || typeof message !== "object" || !allowedRoles.has(message.role)) {
      throw new Error("Each message must have a supported role and text content");
    }
    if (typeof message.content !== "string") {
      throw new Error("Only text message content is supported by this endpoint");
    }
    const content = message.content.trim();
    if (!content) continue;
    parts.push(`${message.role.toUpperCase()}: ${content}`);
  }
  const prompt = parts.join("\n\n");
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
    throw new Error(`Combined message text must be between 1 and ${MAX_PROMPT_CHARS} characters`);
  }
  return prompt;
}

export async function handleChatCompletions(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") || "";
  const cors = corsHeaders(origin, url.origin);

  if (origin && origin !== url.origin) {
    return json(errorBody("Cross-origin requests are not enabled for this NEXUS endpoint."), 403);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "POST") {
    return json(errorBody("POST method required.", "invalid_request_error", "method_not_allowed"), 405, cors);
  }

  const authorization = request.headers.get("Authorization") || "";
  const bearer = authorization.match(/^Bearer\s+([A-Za-z0-9._~-]+)$/i)?.[1] || "";
  if (bearer.split(".").length !== 3 || bearer.length < 40 || bearer.length > 8192) {
    return json(errorBody("A valid signed-in NEXUS Supabase access token is required.", "authentication_error", "invalid_api_key"), 401, cors);
  }

  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return json(errorBody("Request body is too large."), 413, cors);
  }

  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json(errorBody("Request body is too large."), 413, cors);
    }
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(errorBody("The request body must be a JSON object."), 400, cors);
    }
  } catch {
    return json(errorBody("A valid JSON request body is required."), 400, cors);
  }

  if (body.stream === true) {
    return json(errorBody("Streaming responses are not supported yet. Set stream=false.", "invalid_request_error", "unsupported_value"), 400, cors);
  }
  if (body.tools !== undefined || body.functions !== undefined || body.tool_choice !== undefined) {
    return json(errorBody("Client-supplied tools are disabled. NEXUS uses its own permission-checked tools.", "invalid_request_error", "unsupported_parameter"), 400, cors);
  }
  const requestedModel = typeof body.model === "string" ? body.model : DEFAULT_MODEL;
  if (!["nexus", "nexus/free", "nexus/auto"].includes(requestedModel)) {
    return json(errorBody("Only NEXUS-managed free routing models are available.", "invalid_request_error", "model_not_found"), 400, cors);
  }

  let prompt;
  try {
    prompt = messagesToPrompt(body.messages);
  } catch (error) {
    return json(errorBody(error instanceof Error ? error.message : "Invalid messages."), 400, cors);
  }

  const supabaseUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const publishableKey = String(env.SUPABASE_PUBLISHABLE_KEY || "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl) || !publishableKey.startsWith("sb_publishable_")) {
    return json(errorBody("NEXUS gateway backend is not configured.", "server_error", "backend_not_configured"), 503, cors);
  }

  let upstream;
  try {
    upstream = await fetchImpl(`${supabaseUrl}/functions/v1/nexus-ai-engine`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "apikey": publishableKey,
        "authorization": `Bearer ${bearer}`,
        "cache-control": "no-store",
      },
      body: JSON.stringify({ prompt, free_only: true }),
      signal: AbortSignal.timeout(125_000),
    });
  } catch {
    return json(errorBody("NEXUS AI Engine could not be reached. Please retry later.", "server_error", "upstream_unavailable"), 503, cors);
  }

  let result;
  try {
    result = await upstream.json();
  } catch {
    return json(errorBody("NEXUS AI Engine returned an invalid response.", "server_error", "invalid_upstream_response"), 502, cors);
  }

  if (!upstream.ok || result?.success !== true || typeof result?.answer !== "string") {
    const message = typeof result?.error === "string"
      ? result.error.slice(0, 700)
      : "NEXUS AI could not complete this request.";

    // Independent free-tier fallback. Only a clean "no free provider available"
    // response may reach this branch; never retry after a tool may have run.
    if (
      upstream.status === 503 &&
      /^No verified free AI provider is currently available\./i.test(message) &&
      env.AI && typeof env.AI.run === "function"
    ) {
      try {
        const fallback = await env.AI.run("@cf/zai-org/glm-4.7-flash", {
          messages: [
            {
              role: "system",
              content: "You are NEXUS AI's text-only fallback assistant. You have no access to user accounts, private data, databases, live web search, integrations, or tools. Never claim to have performed an action, saved data, checked an account, or verified live information. Do not request passwords, OTPs, API keys, wallet seed phrases, or private keys. For requests requiring NEXUS tools or current information, clearly say this fallback cannot perform that operation.",
            },
            { role: "user", content: prompt },
          ],
          max_tokens: 900,
          temperature: 0.2,
        });
        const fallbackAnswer = typeof fallback?.response === "string"
          ? fallback.response.trim()
          : "";
        if (fallbackAnswer) {
          const completionId = `chatcmpl-nexus-${crypto.randomUUID()}`;
          console.log(JSON.stringify({ event: "nexus_gateway_inference", provider: "Cloudflare Workers AI", model: "@cf/zai-org/glm-4.7-flash", route: "free_fallback", outcome: "success" }));
          return json({
            id: completionId,
            object: "chat.completion",
            created: Math.floor(Date.now() / 1000),
            model: requestedModel,
            choices: [{
              index: 0,
              message: { role: "assistant", content: fallbackAnswer },
              finish_reason: "stop",
            }],
            provider: "Cloudflare Workers AI",
            provider_model: "@cf/zai-org/glm-4.7-flash",
            system_fingerprint: "nexus-edge-cloudflare-free-fallback",
          }, 200, { ...cors, "x-nexus-provider": "Cloudflare Workers AI", "x-nexus-provider-model": "@cf/zai-org/glm-4.7-flash" });
        }
        console.warn(JSON.stringify({ event: "nexus_gateway_inference", provider: "Cloudflare Workers AI", model: "@cf/zai-org/glm-4.7-flash", route: "free_fallback", outcome: "empty_response" }));
      } catch (fallbackError) {
        console.warn(JSON.stringify({ event: "nexus_gateway_inference", provider: "Cloudflare Workers AI", model: "@cf/zai-org/glm-4.7-flash", route: "free_fallback", outcome: "failed", error_type: fallbackError instanceof Error ? fallbackError.name : "unknown" }));
        // Do not expose provider internals or try any billable model.
      }
    }

    return json(errorBody(message, "server_error", "nexus_provider_unavailable"), upstream.ok ? 502 : upstream.status, cors);
  }

  const completionId = `chatcmpl-nexus-${crypto.randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  const provider = typeof result.provider === "string" ? result.provider.slice(0, 80) : "NEXUS AI Engine";
  const providerModel = typeof result.model === "string" ? result.model.slice(0, 120) : "provider_model_unreported";
  console.log(JSON.stringify({ event: "nexus_gateway_inference", provider, model: providerModel, route: "ai_engine", outcome: "success" }));
  return json({
    id: completionId,
    object: "chat.completion",
    created,
    model: requestedModel,
    provider,
    provider_model: providerModel,
    choices: [{
      index: 0,
      message: { role: "assistant", content: result.answer },
      finish_reason: "stop",
    }],
    system_fingerprint: "nexus-edge",
  }, 200, { ...cors, "x-nexus-provider": provider, "x-nexus-provider-model": providerModel });
}


function gameAutomationReadiness() {
  return {
    service: "NEXUS Game Automation Readiness",
    mode: "read-only-compliance-gate",
    checkedAt: new Date().toISOString(),
    automationEnabled: false,
    policy: {
      requireExplicitPublisherPermission: true,
      requireOfficialDocumentedApi: true,
      requireUserApprovedOAuth: true,
      requireSafeTestEnvironment: true,
      neverBypassCaptchaOrAntiCheat: true,
      neverStoreWalletSecrets: true,
      requireHumanApprovalForTransactions: true
    },
    games: [
      { id: "cosmocadia", name: "Cosmocadia", website: "https://cosmocadia.io", status: "blocked_pending_publisher_permission", capability: "No verified external gameplay API or bot permission", allowedNow: ["manual_official_site_access"] },
      { id: "robots-farm", name: "Robots.Farm", website: "https://robots.farm/farm", status: "wallet_login_available_oauth_not_verified", capability: "Official site currently exposes wallet connection; NEXUS OAuth/session delegation and gameplay API permission are not verified", allowedNow: ["manual_official_wallet_connection", "public_information_monitoring"] },
      { id: "defi-kingdoms", name: "DeFi Kingdoms", website: "https://game.defikingdoms.com", status: "read_only_api_only", capability: "Official Community GraphQL API documents public game-data queries, not account gameplay control", allowedNow: ["public_graphql_data_read"] },
      { id: "heroes-of-mavia", name: "Heroes of Mavia", website: "https://www.mavia.com", status: "blocked_pending_current_api_permission", capability: "Current external gameplay API and bot permission not verified", allowedNow: ["manual_official_app_access"] }
    ],
    activationGate: ["publisher_permission", "documented_supported_api", "user_approved_oauth", "safe_test_account", "verified_reward_rules"],
    note: "This endpoint never logs in, clicks gameplay controls, signs transactions, claims rewards, or withdraws funds."
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/game-automation-readiness") {
      if (request.method !== "GET") return json(errorBody("GET method required.", "invalid_request_error", "method_not_allowed"), 405);
      return json(gameAutomationReadiness());
    }
    if (url.pathname === "/v1/chat/completions") {
      return handleChatCompletions(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
