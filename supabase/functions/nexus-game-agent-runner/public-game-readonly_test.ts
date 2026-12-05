import {
  buildPublicGameReadUrl,
  fetchClawCityWorldStatus,
  fetchChainMMOHealth,
  fetchFractalArenaPublicState,
  PUBLIC_GAME_ADAPTER_VERSIONS,
} from "./public-game-readonly.ts";

Deno.test("public adapters use only fixed HTTPS read endpoints", () => {
  const claw = new URL(buildPublicGameReadUrl("clawcity-public-readonly"));
  const chain = new URL(buildPublicGameReadUrl("chainmmo-public-readonly"));
  const fractal = new URL(buildPublicGameReadUrl("fractal-arena-public-readonly"));
  if (claw.origin !== "https://clawcity.app" || claw.pathname !== "/api/world/status") throw new Error("Unexpected ClawCity endpoint.");
  if (chain.origin !== "https://chainmmo.com" || chain.pathname !== "/health") throw new Error("Unexpected ChainMMO endpoint.");
  if (fractal.origin !== "https://fractalarena-server-production.up.railway.app" || fractal.pathname !== "/agents/state") throw new Error("Unexpected Fractal Arena endpoint.");
  if (Object.keys(PUBLIC_GAME_ADAPTER_VERSIONS).length !== 3) throw new Error("Adapter versions are incomplete.");
});

Deno.test("ClawCity adapter sends a bounded GET with redirects and credentials disabled", async () => {
  let request: Request | undefined;
  const snapshot = await fetchClawCityWorldStatus(async (input, init) => {
    request = new Request(input, init);
    return new Response(JSON.stringify({ agents: 12, events: [{ secret: "omit" }], world: { width: 500 }, status: "ok" }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  });
  if (request?.method !== "GET" || request.redirect !== "error" || request.credentials !== "omit") throw new Error("Request was not read-only and isolated.");
  const metrics = snapshot.numeric_metrics as Record<string, number>;
  const counts = snapshot.collection_counts as Record<string, number>;
  if (metrics.agents !== 12 || counts.events !== 1) throw new Error("Public summary metrics were not extracted.");
  if ("secret" in snapshot || JSON.stringify(snapshot).includes("omit")) throw new Error("Individual event data leaked into the summary.");
});

Deno.test("ChainMMO adapter uses unauthenticated GET health only and persists no account or wallet values", async () => {
  let request: Request | undefined;
  const snapshot = await fetchChainMMOHealth(async (input, init) => {
    request = new Request(input, init);
    return new Response(JSON.stringify({
      status: "ok", version: "1.0", wallet: "0x1234", players: [{ address: "0xabcd" }],
    }), { status: 200 });
  });
  if (request?.method !== "GET" || request.redirect !== "error" || request.credentials !== "omit") throw new Error("ChainMMO request was not read-only and isolated.");
  if (request.headers.has("authorization")) throw new Error("Public ChainMMO health request must not carry credentials.");
  if (snapshot.status !== "ok" || snapshot.version !== "1.0") throw new Error("Health metadata missing.");
  if (JSON.stringify(snapshot).includes("0x1234") || JSON.stringify(snapshot).includes("0xabcd")) throw new Error("Sensitive account data was persisted.");
});

Deno.test("Fractal Arena public state adapter is GET-only, unauthenticated and strips wallet/deposit details", async () => {
  let request: Request | undefined;
  const snapshot = await fetchFractalArenaPublicState(async (input, init) => {
    request = new Request(input, init);
    return new Response(JSON.stringify({
      status: "ok",
      version: "agent-api-v1",
      capabilities: ["ladder", "fosse", "campaign"],
      deposit_address: "bc1qprivate-looking",
      treasury: { address: "bc1qtreasury" },
      active_modes: ["free_fosse"],
    }), { status: 200 });
  });
  if (request?.method !== "GET" || request.redirect !== "error" || request.credentials !== "omit") throw new Error("Fractal request was not isolated.");
  if (request.headers.has("authorization")) throw new Error("Public state must not carry an agent API key.");
  if (snapshot.status !== "ok" || snapshot.version !== "agent-api-v1") throw new Error("Public state metadata missing.");
  const counts = snapshot.collection_counts as Record<string, number>;
  if (counts.capabilities !== 3 || counts.active_modes !== 1) throw new Error("Public capability counts missing.");
  const serialized = JSON.stringify(snapshot);
  if (serialized.includes("bc1q") || serialized.includes("deposit_address") || serialized.includes("treasury")) throw new Error("Wallet/deposit information leaked into the persisted snapshot.");
});

Deno.test("public adapters reject HTTP errors, redirects, invalid JSON and oversized bodies", async () => {
  for (const fetcher of [
    async () => new Response("no", { status: 503 }),
    async () => new Response("not-json", { status: 200 }),
    async () => new Response("x".repeat(33_000), { status: 200 }),
  ]) {
    let rejected = false;
    try { await fetchClawCityWorldStatus(fetcher); } catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe response was accepted.");
  }
  let redirectRejected = false;
  try {
    await fetchChainMMOHealth(async () => Response.redirect("https://attacker.example/", 302));
  } catch { redirectRejected = true; }
  if (!redirectRejected) throw new Error("Redirect response was accepted.");
});
