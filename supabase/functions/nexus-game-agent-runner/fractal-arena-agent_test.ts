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


import {
  fetchFractalArenaFosseOptions,
  playFractalArenaFreeFosseFight,
  FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION,
} from "./fractal-arena-agent.ts";

const testApiKey = "agent_12345678-1234-1234-1234-123456789012.secretmaterial1234567890";

Deno.test("Fractal Arena gameplay adapter version is explicit and separate", () => {
  if (FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION !== "fractal-arena-free-fosse-gameplay-v1") {
    throw new Error("Unexpected Fractal Arena gameplay adapter version.");
  }
});

Deno.test("Fosse options are read with authenticated GET and bounded free quota", async () => {
  let request: Request | undefined;
  const options = await fetchFractalArenaFosseOptions(testApiKey, async (input, init) => {
    request = new Request(input, init);
    return Response.json({
      free_fights_remaining: 5,
      options: [{}, {}, {}],
      wallet_address: "bc1q-secret",
      api_key: "must-not-persist",
    });
  });
  if (request?.url !== FRACTAL_ARENA_AGENT_API + "/agents/fosse/options") throw new Error("Unexpected Fosse options endpoint.");
  if (request.method !== "GET" || request.redirect !== "error" || request.credentials !== "omit") {
    throw new Error("Fosse options request is not isolated read-only GET.");
  }
  if (new Headers(request.headers).get("Authorization") !== "Bearer " + testApiKey) throw new Error("Fosse options API key missing.");
  if (options.free_fights_remaining !== 5 || options.option_count !== 3 || options.chosen_index !== 0) throw new Error("Fosse quota/options were not parsed.");
  if (JSON.stringify(options).includes("bc1q") || JSON.stringify(options).includes("must-not-persist")) {
    throw new Error("Private values leaked from Fosse options.");
  }
});

Deno.test("Fosse adapter chooses the strongest documented type matchup", async () => {
  const options = await fetchFractalArenaFosseOptions(testApiKey, async () => Response.json({
    free_fights_remaining: 4,
    team: [{ type: "HASH" }, { type: "HASH" }, { type: "HASH" }],
    options: [
      { index: 0, entities: [{ type: "GENESIS" }, { type: "GENESIS" }, { type: "GENESIS" }] },
      { index: 1, entities: [{ type: "MINING" }, { type: "MINING" }, { type: "MINING" }] },
      { index: 2, entities: [{ type: "LEDGER" }, { type: "LEDGER" }, { type: "LEDGER" }] },
    ],
  }));
  if (options.chosen_index !== 1 || options.selection_reason !== "highest_type_matchup_score") {
    throw new Error("The free-Fosse adapter did not select the strongest type matchup.");
  }
});

Deno.test("Fosse options fail closed when quota or three choices are unavailable", async () => {
  for (const body of [
    { options: [{}, {}, {}] },
    { free_fights_remaining: 6, options: [{}, {}, {}] },
    { free_fights_remaining: 2, options: [{}, {}] },
  ]) {
    let failed = false;
    try { await fetchFractalArenaFosseOptions(testApiKey, async () => Response.json(body)); }
    catch { failed = true; }
    if (!failed) throw new Error("Malformed free-fight options were accepted.");
  }
});

Deno.test("Free Fosse fight sends exactly is_free=true and no stake fields", async () => {
  let request: Request | undefined;
  const result = await playFractalArenaFreeFosseFight(testApiKey, 2, async (input, init) => {
    request = new Request(input, init);
    return Response.json({
      result: "win",
      is_free: true,
      bet_tier: "free",
      bet_tier_requested: "free",
      bet_amount: 0,
      payout: 0,
      chosen: { index: 2 },
      xp_gained: 50,
      balance_fractalarena: "999",
      free_fights_remaining: 4,
      energy: 99,
      serial: 7,
      level_events: [],
      events: [{ type: "turn" }],
      wallet_address: "bc1q-private",
      api_key: "agent-secret-not-for-storage",
      private_key: "must-never-be-saved",
    });
  });
  if (request?.url !== FRACTAL_ARENA_AGENT_API + "/agents/fosse/fight") throw new Error("Unexpected Fosse fight endpoint.");
  if (request.method !== "POST" || request.redirect !== "error" || request.credentials !== "omit") {
    throw new Error("Fosse action request is not isolated.");
  }
  const headers = new Headers(request.headers);
  if (headers.get("Authorization") !== "Bearer " + testApiKey) throw new Error("Fosse API key missing.");
  const body = await request.json() as Record<string, unknown>;
  if (body.is_free !== true || body.chosen_index !== 2) throw new Error("Free-fight request body is incorrect.");
  for (const forbidden of ["bet_tier", "stake", "amount", "wallet_address", "signature", "private_key"]) {
    if (forbidden in body) throw new Error("Forbidden paid/wallet field was sent: " + forbidden);
  }
  const encoded = JSON.stringify(result);
  if (
    result.is_free !== true || result.result !== "win" || result.xp_gained !== 50 ||
    result.bet_amount !== 0 || result.payout !== 0 || result.free_fights_remaining !== 4 ||
    result.chosen_index !== 2 || "reward" in result || "reward_locked" in result
  ) {
    throw new Error("Free Fosse response must prove zero-stake settlement and retain only XP/progression.");
  }
  for (const privateValue of ["bc1q-private", "agent-secret-not-for-storage", "must-never-be-saved", "999"]) {
    if (encoded.includes(privateValue)) throw new Error("Private or unapproved field persisted: " + privateValue);
  }
});

Deno.test("Free Fosse adapter rejects a success response without the chosen option receipt", async () => {
  let failed = false;
  try {
    await playFractalArenaFreeFosseFight(testApiKey, 1, async () => Response.json({
      result: "win",
      is_free: true,
      bet_tier: "free",
      bet_tier_requested: "free",
      bet_amount: 0,
      payout: 0,
      xp_gained: 50,
      free_fights_remaining: 4,
    }));
  } catch { failed = true; }
  if (!failed) throw new Error("Fosse fight was accepted without the publisher's chosen-option receipt.");
});

Deno.test("Free Fosse adapter rejects contradictory or unrecognized successful responses", async () => {
  for (const body of [
    { is_free: false, won: true },
    {},
  ]) {
    let failed = false;
    try {
      await playFractalArenaFreeFosseFight(testApiKey, 0, async () => Response.json(body));
    } catch { failed = true; }
    if (!failed) throw new Error("Unverified or contradictory Fosse response was accepted as a completed fight.");
  }
});

Deno.test("Free Fosse adapter rejects invalid option indices before network access", async () => {
  for (const index of [-1, 3, 1.5, Number.NaN]) {
    let called = false;
    let failed = false;
    try {
      await playFractalArenaFreeFosseFight(testApiKey, index, async () => {
        called = true;
        return Response.json({ won: true });
      });
    } catch { failed = true; }
    if (!failed || called) throw new Error("Invalid Fosse option index reached the network.");
  }
});
