import { registerFractalArenaAgent, FRACTAL_ARENA_AGENT_API } from "./fractal-arena-agent.ts";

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
