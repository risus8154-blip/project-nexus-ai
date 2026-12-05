import {
  GAME_NEWS_SOURCES,
  classifyGameNews,
  cryptoAutoplayResearchSignal,
  parseGameNewsFeed,
  readBoundedFeed,
  safeNewsLink,
  withGameDiscoveryCors,
} from "./discovery.ts";

Deno.test("game discovery uses fixed public Google News RSS queries", () => {
  if (GAME_NEWS_SOURCES.length !== 6) throw new Error("Expected six fixed public discovery queries.");
  for (const source of GAME_NEWS_SOURCES) {
    if (!source.id || !source.label || !source.query) throw new Error("Source metadata is incomplete.");
    const query = source.query.toLowerCase();
    if (!/(web3|blockchain|gamefi|crypto)/.test(query)) throw new Error("Every search must be crypto/Web3 scoped.");
    if (!/(ai agent|agent api|mcp|autoplay|bots allowed|automation allowed)/.test(query)) throw new Error("Every search must include an AI-agent/autoplay acceptance signal.");
  }
});

Deno.test("pre-registration language is classified as a candidate, not verified status", () => {
  const result = classifyGameNews("Web3 title opens pre-registration", "Register now for the upcoming playtest.");
  if (result.candidate_stage !== "prereg_candidate") throw new Error("Pre-registration candidate classification failed.");
  if (!result.evidence_terms.includes("pre-registration language")) throw new Error("Evidence language missing.");
});

Deno.test("upcoming, beta and generic news stay distinct", () => {
  if (classifyGameNews("New blockchain game coming soon", "").candidate_stage !== "upcoming_candidate") throw new Error("Upcoming classification failed.");
  if (classifyGameNews("Web3 game open beta begins this week", "").candidate_stage !== "live_beta_candidate") throw new Error("Beta classification failed.");
  if (classifyGameNews("GameFi studio raises funding", "").candidate_stage !== "news") throw new Error("Generic news must not be marked as a game stage.");
});

Deno.test("only HTTPS Google News source URLs pass", () => {
  if (!safeNewsLink("https://news.google.com/rss/articles/example")) throw new Error("Google News URL rejected.");
  for (const value of [
    "http://news.google.com/rss",
    "https://evil.example/article",
    "https://user:pass@news.google.com/rss",
    "javascript:alert(1)",
    "not a URL",
  ]) {
    if (safeNewsLink(value) !== null) throw new Error("Unsafe source URL accepted: " + value);
  }
});

Deno.test("RSS parsing preserves source, publication date, and unverified status", () => {
  const xml = `<?xml version="1.0"?>
  <rss><channel><item>
    <title>Web3 game with official AI agent API opens pre-registration</title>
    <link>https://news.google.com/rss/articles/example-1</link>
    <description><![CDATA[An upcoming blockchain browser game supports autonomous AI-agent gameplay and opened registration for a beta test.]]></description>
    <source url="https://publisher.example">Publisher Example</source>
    <pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate>
  </item></channel></rss>`;
  const rows = parseGameNewsFeed(xml, GAME_NEWS_SOURCES[0], "2026-12-03T10:10:00.000Z");
  if (rows.length !== 1) throw new Error("Expected one qualifying crypto AI-agent game lead.");
  if (rows[0].candidate_stage !== "prereg_candidate") throw new Error("Candidate stage mismatch.");
  if (rows[0].verification_status !== "unverified") throw new Error("Discovery lead must remain unverified.");
  if (rows[0].publisher !== "Publisher Example") throw new Error("Publisher not parsed.");
  if (rows[0].published_at !== "2026-12-03T10:00:00.000Z") throw new Error("Published date mismatch.");
  if (rows[0].observed_at !== "2026-12-03T10:10:00.000Z") throw new Error("Observed date mismatch.");
});

Deno.test("discovery rejects ordinary games and crypto projects without AI-autoplay acceptance signals", () => {
  const xml = `<rss><channel>
    <item><title>Popular browser game adds new season</title><link>https://news.google.com/rss/articles/ordinary-game</link><description>Millions play this browser game.</description></item>
    <item><title>Crypto game opens free rewards</title><link>https://news.google.com/rss/articles/crypto-no-agent</link><description>A blockchain game has a new token reward campaign.</description></item>
    <item><title>Crypto AI chatbot launch</title><link>https://news.google.com/rss/articles/crypto-not-game</link><description>Web3 AI agents are available for trading, not gaming.</description></item>
  </channel></rss>`;
  const rows = parseGameNewsFeed(xml, GAME_NEWS_SOURCES[0], "2026-12-03T10:10:00.000Z");
  if (rows.length !== 0) throw new Error("Non-qualifying discovery leads must be excluded.");
});

Deno.test("AI governance and wallet-council news are not playable games", () => {
  const xml = `<rss><channel><item>
    <title>Deloitte, DMCC and the Blockchain Game Alliance form a council to govern AI agents that control wallets</title>
    <link>https://news.google.com/rss/articles/wallet-governance-council</link>
    <description>AI agents will have wallet permissions and governance oversight.</description>
  </item></channel></rss>`;
  const rows = parseGameNewsFeed(xml, GAME_NEWS_SOURCES[0], "2026-12-05T13:00:00.000Z");
  if (rows.length !== 0) throw new Error("AI-agent governance news without playable-game context must be excluded.");
  if (cryptoAutoplayResearchSignal(
    "Web3 game alliance offers AI agent interface",
    "AI agents are supported for wallet governance and organisation management."
  ) !== null) {
    throw new Error("An AI-agent API signal without a playable-game context must be excluded.");
  }
  if (!cryptoAutoplayResearchSignal(
    "Web3 browser game offers an official AI agent API",
    "The publisher explicitly supports autonomous agent gameplay and battles."
  )) {
    throw new Error("A publisher-supported playable Web3 AI-agent game should remain discoverable.");
  }
});

Deno.test("explicitly disallowed bot and automation policies always exclude a lead", () => {
  const xml = `<rss><channel>
    <item><title>Web3 browser game has an AI agent API</title><link>https://news.google.com/rss/articles/disallowed-bot</link><description>Third-party bots are not allowed and automated gameplay is prohibited.</description></item>
  </channel></rss>`;
  const rows = parseGameNewsFeed(xml, GAME_NEWS_SOURCES[0], "2026-12-03T10:10:00.000Z");
  if (rows.length !== 0) throw new Error("An explicitly disallowed automation policy must be excluded.");
});

Deno.test("AI-autoplay research signal requires crypto gaming and positive agent support", () => {
  if (!cryptoAutoplayResearchSignal("Web3 browser game official AI agent API", "Autonomous agent gameplay is supported.")) throw new Error("Qualified crypto agent game rejected.");
  if (cryptoAutoplayResearchSignal("Ordinary browser game with official agent API", "AI agent API is supported.")) throw new Error("Non-crypto game accepted.");
  if (cryptoAutoplayResearchSignal("Blockchain game new season", "No agent API or bot support.")) throw new Error("Crypto game without automation support accepted.");
  if (cryptoAutoplayResearchSignal("Web3 game with AI agent API", "Bots are prohibited by the official rules.")) throw new Error("Explicit prohibition did not override positive signal.");
});

Deno.test("an API mention without explicit gameplay support is not sufficient", () => {
  if (cryptoAutoplayResearchSignal("Web3 browser game with official AI agent API", "The API exposes public profiles and read-only account balances only.")) {
    throw new Error("A read-only API must not qualify as AI-autoplay support.");
  }
  if (!cryptoAutoplayResearchSignal("Web3 browser game with official AI agent API", "The official agent API supports automated gameplay and battles.")) {
    throw new Error("Explicit gameplay support should qualify as a research lead.");
  }
});

Deno.test("RSS parser drops external article links and malformed dates", () => {
  const xml = `<rss><channel>
    <item><title>Unsafe</title><link>https://evil.example/story</link></item>
    <item><title>Web3 game official AI agent API</title><link>https://news.google.com/rss/articles/ok</link><description>AI agent gameplay is supported.</description><pubDate>not-a-date</pubDate></item>
  </channel></rss>`;
  const rows = parseGameNewsFeed(xml, GAME_NEWS_SOURCES[1], "2026-12-03T10:10:00.000Z");
  if (rows.length !== 1) throw new Error("Unapproved article link was not dropped.");
  if (rows[0].published_at !== null) throw new Error("Malformed publication date should be null.");
});

Deno.test("bounded reader rejects responses above the feed limit", async () => {
  const data = "x".repeat(900_000);
  const response = new Response(data, { headers: { "Content-Length": String(data.length) } });
  let failed = false;
  try { await readBoundedFeed(response); } catch { failed = true; }
  if (!failed) throw new Error("Oversized feed should be rejected.");
});


Deno.test("browser CORS preflight is answered before user authentication", async () => {
  let handlerCalled = false;
  const fetchHandler = withGameDiscoveryCors(async () => {
    handlerCalled = true;
    return Response.json({ ok: true });
  });
  const preflight = await fetchHandler(new Request("https://example.test", { method: "OPTIONS" }));
  if (preflight.status !== 200) throw new Error("CORS preflight did not return HTTP 200.");
  if (preflight.headers.get("Access-Control-Allow-Origin") !== "*") throw new Error("CORS origin header missing.");
  if (!preflight.headers.get("Access-Control-Allow-Headers")?.includes("authorization")) throw new Error("Authorization header is not allowed by CORS.");
  if (!preflight.headers.get("Access-Control-Allow-Methods")?.includes("POST")) throw new Error("POST is not allowed by CORS.");
  if (handlerCalled) throw new Error("Preflight must not reach authenticated discovery handler.");
});

Deno.test("normal discovery responses also receive CORS headers", async () => {
  const fetchHandler = withGameDiscoveryCors(async () => Response.json({ ok: true }));
  const response = await fetchHandler(new Request("https://example.test", { method: "POST" }));
  if (response.headers.get("Access-Control-Allow-Origin") !== "*") throw new Error("CORS header missing from POST response.");
  if ((await response.json()).ok !== true) throw new Error("Normal response body was not preserved.");
});

Deno.test("discovery coverage includes agent APIs, MCP, free-play and browser automation", () => {
  const ids = new Set(GAME_NEWS_SOURCES.map(source => source.id));
  if (ids.size !== GAME_NEWS_SOURCES.length) throw new Error("Discovery source IDs must be unique.");
  const all = GAME_NEWS_SOURCES.map(source => source.query.toLowerCase()).join(" ");
  for (const term of ["agent api", "mcp", "free to play", "no deposit", "browser game", "sdk"]) {
    if (!all.includes(term)) throw new Error("Discovery query coverage missing: " + term);
  }
  for (const source of GAME_NEWS_SOURCES) {
    if (source.query.length > 500) throw new Error("Discovery query exceeds the bounded search length.");
  }
});
