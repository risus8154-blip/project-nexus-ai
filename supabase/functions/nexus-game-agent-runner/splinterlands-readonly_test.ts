import {
  buildSplinterlandsBalancesUrl,
  fetchSplinterlandsBalances,
  normalizeSplinterlandsUsername,
} from "./splinterlands-readonly.ts";

Deno.test("normalizes a valid Splinterlands username", () => {
  if (normalizeSplinterlandsUsername("  Player.123 ") !== "player.123") {
    throw new Error("Username was not normalized.");
  }
});

Deno.test("rejects unsafe usernames", () => {
  for (const value of ["", "../evil", "https://evil.example", "a", "name with spaces"]) {
    let rejected = false;
    try { normalizeSplinterlandsUsername(value); } catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe username was accepted: " + value);
  }
});

Deno.test("constructs only the fixed official public balances endpoint", () => {
  const url = new URL(buildSplinterlandsBalancesUrl("test-player"));
  if (url.origin !== "https://api.splinterlands.com" ||
      url.pathname !== "/players/balances" ||
      url.searchParams.get("username") !== "test-player") {
    throw new Error("Unexpected API URL.");
  }
});

Deno.test("fetches public balances using GET without redirects", async () => {
  let calledUrl = "";
  let calledMethod = "";
  let calledRedirect = "";
  const result = await fetchSplinterlandsBalances("test-player", async (input, init) => {
    calledUrl = String(input);
    calledMethod = String(init?.method);
    calledRedirect = String(init?.redirect);
    return new Response(JSON.stringify({ DEC: 12.5, SPS: 3, player: "test-player", ignored: { nested: true } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  if (calledMethod !== "GET" || calledRedirect !== "error") throw new Error("Request was not read-only and redirect-safe.");
  if (!calledUrl.startsWith("https://api.splinterlands.com/players/balances?")) throw new Error("Unexpected host.");
  const balances = result.balances as Record<string, unknown>;
  if (balances.DEC !== 12.5 || balances.SPS !== 3 || "ignored" in balances) {
    throw new Error("Balance response was not safely reduced.");
  }
});

Deno.test("rejects non-JSON and oversized API responses", async () => {
  let invalidRejected = false;
  try {
    await fetchSplinterlandsBalances("test-player", async () => new Response("not-json", { status: 200 }));
  } catch { invalidRejected = true; }
  if (!invalidRejected) throw new Error("Invalid JSON was accepted.");

  let oversizedRejected = false;
  try {
    await fetchSplinterlandsBalances("test-player", async () =>
      new Response("x".repeat(17_000), { status: 200 }));
  } catch { oversizedRejected = true; }
  if (!oversizedRejected) throw new Error("Oversized response was accepted.");
});
