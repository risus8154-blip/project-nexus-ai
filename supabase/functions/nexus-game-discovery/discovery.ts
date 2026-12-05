export type GameDiscoveryItem = {
  id: string;
  title: string;
  url: string;
  snippet: string;
  publisher: string;
  published_at: string | null;
  candidate_stage: "prereg_candidate" | "upcoming_candidate" | "live_beta_candidate" | "news";
  evidence_terms: string[];
  verification_status: "unverified";
  source_name: string;
  observed_at: string;
};

export type FeedSource = {
  id: string;
  label: string;
  query: string;
};

// Every query is restricted to crypto/Web3 games and a positive AI-agent/autoplay
// integration signal. News remains a lead only; official Terms/API review is mandatory.
export const GAME_NEWS_SOURCES: FeedSource[] = [
  {
    id: "web3-official-agent-apis",
    label: "Crypto/Web3 games with official AI-agent APIs",
    query: '("web3 game" OR "blockchain game" OR GameFi OR "crypto game") ("official AI agent API" OR "game agent API" OR "autonomous agent gameplay")',
  },
  {
    id: "web3-agent-mcp-games",
    label: "Crypto/Web3 browser games with agent or MCP gameplay",
    query: '("browser game" OR "web game" OR "web3 game") (blockchain OR crypto OR GameFi OR token) ("MCP server" OR "MCP gameplay" OR "agent interface" OR "AI agents supported")',
  },
  {
    id: "crypto-bot-permission",
    label: "Crypto games with explicit bot/automation permission",
    query: '("crypto game" OR "blockchain game" OR GameFi OR "Web3 game") ("bots allowed" OR "automation allowed" OR "autoplay supported" OR "AI agents welcome")',
  },
  {
    id: "web3-ai-autoplay-launches",
    label: "Web3 AI-autoplay game launches and betas",
    query: '("Web3 game" OR "blockchain game" OR GameFi) ("AI agent" OR "agent API" OR MCP) (launch OR release OR open beta OR testnet OR playtest)',
  },
  {
    id: "free-crypto-agent-games",
    label: "Free-to-play/no-deposit crypto games with agent APIs",
    query: '("free to play" OR "no deposit" OR "zero deposit") ("blockchain game" OR "Web3 game" OR GameFi OR "crypto browser game") ("AI agent API" OR "agent SDK" OR "agent gameplay" OR "MCP server")',
  },
  {
    id: "browser-crypto-autoplay",
    label: "Browser crypto games that support autonomous gameplay",
    query: '("browser game" OR "crypto browser game" OR "web game") (blockchain OR crypto OR token OR NFT OR GameFi) ("autonomous agents" OR "AI agent" OR "bot-friendly" OR "official agent API")',
  },
];

const MAX_ITEMS_PER_FEED = 25;
const MAX_FEED_BYTES = 850_000;
const ALLOWED_HOST = "news.google.com";

// Research filter only: crypto/Web3 game signal + positive AI-agent/autoplay
// signal are both required. Explicit bot/automation prohibitions always win.
// Passing this filter does NOT prove official permission or enable gameplay.
const CRYPTO_SIGNAL = /\b(web3|web\s*3|blockchain|gamefi|crypto(?:currency)?|on[ -]?chain|nft|tokenized?)\b/i;
// Require actual playable-game context; "Blockchain Game Alliance" alone is not a game.
const PLAYABLE_GAME_SIGNAL = /\b(?:gameplay|browser[ -]based games?|browser games?|web games?|playable games?|play(?:s|ing)? (?:the )?(?:game|games|battle|arena|quest)|in[ -]?game|fights?|battles?|matchmaking|arenas?|quests?|autoplay)\b/i;
const ACCEPTANCE_SIGNAL = /(?:official.{0,45}(?:ai[ -]?)?agent\s*(?:api|sdk|interface).{0,100}(?:gameplay|play(?:able)?|battle|fight|autoplay)|(?:agent\s*api|mcp\s*(?:server|gameplay|interface|tools)).{0,100}(?:support|allow|permit|provide|enable).{0,30}(?:gameplay|play|battle|fight|autoplay)|ai[ -]?agents?.{0,35}(?:supported|allowed|welcome|can play|playable|gameplay)|autonomous\s+agents?.{0,45}(?:supported|allowed|welcome|gameplay|play|battle|fight)|bots?.{0,25}(?:allowed|permitted|supported|welcome).{0,50}(?:gameplay|play|battle|fight|autoplay)|(?:gameplay|autoplay|automated play).{0,35}(?:allowed|permitted|supported).{0,35}bots?)/i;
const DISALLOWED_SIGNAL = /(?:no|not|never|prohibit(?:ed|s)?|ban(?:ned|s)?|disallow(?:ed|s)?|forbid(?:den|s)?)\s+(?:(?:third[ -]?party|external|automated|gameplay)\s+){0,2}(?:ai[ -]?)?(?:bots?|agents?|automation|autoplay)|(?:bots?|agents?|automation|autoplay).{0,35}(?:prohibit(?:ed|s)?|banned|not allowed|not permitted|against the rules)|anti[ -]?bot|bot detection/i;

export function cryptoAutoplayResearchSignal(title: string, snippet: string): string | null {
  const text = (String(title || "") + " " + String(snippet || "")).replace(/\s+/g, " ").trim();
  if (!CRYPTO_SIGNAL.test(text) || !PLAYABLE_GAME_SIGNAL.test(text) || DISALLOWED_SIGNAL.test(text)) return null;
  const match = text.match(ACCEPTANCE_SIGNAL);
  if (!match) return null;
  const signal = match[0].toLowerCase();
  if (/mcp/.test(signal)) return "MCP/agent gameplay interface signal";
  if (/official|agent api|game agent/.test(signal)) return "Official AI-agent API/SDK signal";
  if (/bot/.test(signal)) return "Bot permission/support signal";
  if (/autoplay|automation/.test(signal)) return "Autoplay/automation permission signal";
  return "AI-agent gameplay support signal";
}

function decodeXml(value: string): string {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (match, raw) => {
      const code = Number(raw);
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return match;
      try { return String.fromCodePoint(code); } catch { return match; }
    })
    .replace(/\s+/g, " ")
    .trim();
}

function tagText(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match ? decodeXml(match[1]).slice(0, 2000) : "";
}

export function safeNewsLink(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== ALLOWED_HOST) return null;
    if (url.username || url.password) return null;
    return url.href.slice(0, 1800);
  } catch {
    return null;
  }
}

function dateIso(raw: string): string | null {
  if (!raw) return null;
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export function classifyGameNews(title: string, snippet: string): {
  candidate_stage: GameDiscoveryItem["candidate_stage"];
  evidence_terms: string[];
} {
  const text = (title + " " + snippet).toLowerCase();
  const evidence_terms: string[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/pre[ -]?register|pre[ -]?registration|registration is open|register now/, "pre-registration language"],
    [/playtest|closed test|open test|testnet|alpha test|beta test/, "test/playtest language"],
    [/launch(?:es|ed)?|release date|goes live|now live|available now|open beta/, "launch/live language"],
    [/upcoming|coming soon|roadmap/, "upcoming/roadmap language"],
  ];
  for (const [pattern, label] of patterns) {
    if (pattern.test(text)) evidence_terms.push(label);
  }
  if (/pre[ -]?register|pre[ -]?registration|registration is open|register now/.test(text)) {
    return { candidate_stage: "prereg_candidate", evidence_terms };
  }
  if (/upcoming|coming soon|launch date|release date|will launch|set to launch/.test(text)) {
    return { candidate_stage: "upcoming_candidate", evidence_terms };
  }
  if (/playtest|closed test|open test|testnet|alpha test|beta test|open beta|now live|available now|goes live/.test(text)) {
    return { candidate_stage: "live_beta_candidate", evidence_terms };
  }
  return { candidate_stage: "news", evidence_terms };
}

export function parseGameNewsFeed(
  xml: string,
  source: FeedSource,
  observedAt: string,
): GameDiscoveryItem[] {
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) return [];
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const items: GameDiscoveryItem[] = [];
  const seen = new Set<string>();
  for (const block of blocks.slice(0, MAX_ITEMS_PER_FEED)) {
    const title = tagText(block, "title");
    let rawLink = tagText(block, "link");
    if (!rawLink) {
      rawLink = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i)?.[1] || "";
    }
    const url = safeNewsLink(rawLink);
    if (!title || !url || seen.has(url)) continue;
    seen.add(url);
    const snippet = (
      tagText(block, "description") ||
      tagText(block, "summary") ||
      tagText(block, "content:encoded")
    ).slice(0, 900);
    if (!cryptoAutoplayResearchSignal(title, snippet)) continue;
    const sourceMatch = block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
    const publisher = sourceMatch ? decodeXml(sourceMatch[1]).slice(0, 120) : "Google News publisher not supplied";
    const published = dateIso(tagText(block, "pubDate") || tagText(block, "published") || tagText(block, "updated"));
    const stage = classifyGameNews(title, snippet);
    const id = awaitlessHash(url);
    items.push({
      id,
      title: title.slice(0, 260),
      url,
      snippet,
      publisher,
      published_at: published,
      candidate_stage: stage.candidate_stage,
      evidence_terms: stage.evidence_terms,
      verification_status: "unverified",
      source_name: source.label,
      observed_at: observedAt,
    });
  }
  return items;
}

function awaitlessHash(value: string): string {
  // Stable non-cryptographic key for browser de-duplication; source URL remains authoritative.
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return "gn-" + (hash >>> 0).toString(16);
}

export async function readBoundedFeed(response: Response): Promise<string> {
  if (!response.body) throw new Error("Feed response is empty.");
  const declared = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > MAX_FEED_BYTES) throw new Error("Feed exceeds size limit.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_FEED_BYTES) {
        await reader.cancel("Feed exceeds size limit.");
        throw new Error("Feed exceeds size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(joined);
}


export const GAME_DISCOVERY_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function withGameDiscoveryCors(
  handler: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    // Browser preflight requests have no bearer token; return before auth middleware.
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: GAME_DISCOVERY_CORS_HEADERS });
    }
    const response = await handler(req);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(GAME_DISCOVERY_CORS_HEADERS)) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}
