import { registerFractalArenaAgent, fetchFractalArenaAgentStatus, FRACTAL_ARENA_AGENT_API } from "./fractal-arena-agent.ts";

Deno.test("Fractal Arena adapter uses the publisher-documented fixed API hostname", () => {
  const api = new URL(FRACTAL_ARENA_AGENT_API);
  if (api.protocol !== "https:" || api.hostname !== "fractal-arena-server-production.up.railway.app") {
    throw new Error("Fractal Arena API host does not match the official agent API documentation.");
  }
});

Deno.test("Fractal Arena registration uses the fixed HTTPS API and sends no wallet data", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const result = await registerFractalArenaAgent("NEXUS-TEST1234", async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return Response.json({ agent_id: "agent-test-12345678", api_key: "agent_12345678-1234-1234-1234-123456789012.secretmaterial1234567890" });
  });
  if (capturedUrl !== FRACTAL_ARENA_AGENT_API + "/agents/register") throw new Error("Unexpected registration endpoint.");
  if (capturedInit?.method !== "POST" || capturedInit.redirect !== "error" || capturedInit.credentials !== "omit") {
    throw new Error("Registration request safety settings are missing.");
  }
  const body = JSON.parse(String(capturedInit.body));
  if (body.name !== "NEXUS-TEST1234" || "wallet_address" in body || "signature" in body || "private_key" in body) {
    throw new Error("Registration must be no-wallet and must not send signing material.");
  }
  if (result.external_agent_id !== "agent-test-12345678" || !result.api_key.startsWith("agent_")) {
    throw new Error("Valid registration response was not parsed.");
  }
});

Deno.test("Fractal Arena registration rejects arbitrary names before network access", async () => {
  let called = false;
  let failed = false;
  try {
    await registerFractalArenaAgent("bad name", async () => {
      called = true;
      return Response.json({});
    });
  } catch { failed = true; }
  if (!failed || called) throw new Error("Invalid public agent name was not rejected locally.");
});

Deno.test("Fractal Arena registration rejects malformed credentials", async () => {
  let failed = false;
  try {
    await registerFractalArenaAgent("NEXUS-TEST1234", async () =>
      Response.json({ agent_id: "agent-test-12345678", api_key: "not-a-valid-key" })
    );
  } catch { failed = true; }
  if (!failed) throw new Error("Malformed API key was accepted.");
});

Deno.test("Fractal Arena registration never includes provider response body in errors", async () => {
  let message = "";
  try {
    await registerFractalArenaAgent("NEXUS-TEST1234", async () =>
      new Response(JSON.stringify({ api_key: "agent_secret_should_not_leak" }), { status: 500 })
    );
  } catch (error) { message = error instanceof Error ? error.message : String(error); }
  if (!message.includes("HTTP 500") || message.includes("agent_secret_should_not_leak")) {
    throw new Error("Provider error response was not safely sanitized.");
  }
});

Deno.test("Fractal Arena account monitor uses GET and persists only allowlisted numeric metrics", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const snapshot = await fetchFractalArenaAgentStatus(
    "agent_12345678-1234-1234-1234-123456789012.secretmaterial1234567890",
    async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return Response.json({
        balance_fractalarena: 23.5,
        energy: 80,
        daily_free_fights_remaining: 3,
        wallet_address: "bc1q-secret-wallet",
        email: "private@example.test",
        api_key: "agent_secret_should_not_persist",
      });
    },
  );
  if (capturedUrl !== FRACTAL_ARENA_AGENT_API + "/agents/me") throw new Error("Unexpected account status endpoint.");
  if (capturedInit?.method !== "GET" || capturedInit.redirect !== "error" || capturedInit.credentials !== "omit") {
    throw new Error("Account status request safety settings are missing.");
  }
  const headers = new Headers(capturedInit.headers);
  if (headers.get("Authorization") !== "Bearer agent_12345678-1234-1234-1234-123456789012.secretmaterial1234567890") {
    throw new Error("Account status API key was not sent as a bearer credential.");
  }
  const encoded = JSON.stringify(snapshot);
  if (!encoded.includes('"balance_fractalarena":23.5') || !encoded.includes('"energy":80')) throw new Error("Expected numeric account metrics were not retained.");
  for (const privateValue of ["bc1q-secret-wallet", "private@example.test", "agent_secret_should_not_persist"]) {
    if (encoded.includes(privateValue)) throw new Error("Private account field was persisted: " + privateValue);
  }
});

Deno.test("Fractal Arena account monitor rejects malformed API keys before network access", async () => {
  let called = false;
  let failed = false;
  try {
    await fetchFractalArenaAgentStatus("bad-key", async () => {
      called = true;
      return Response.json({});
    });
  } catch { failed = true; }
  if (!failed || called) throw new Error("Malformed stored API key was not rejected locally.");
});
