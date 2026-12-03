import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  GAME_NEWS_SOURCES,
  parseGameNewsFeed,
  readBoundedFeed,
  safeNewsLink,
} from "./discovery.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FEED_TIMEOUT_MS = 9_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function feedUrl(query: string): string {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", query);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");
  return url.toString();
}

async function fetchSource(source: typeof GAME_NEWS_SOURCES[number], observedAt: string) {
  const url = feedUrl(source.query);
  if (new URL(url).hostname !== "news.google.com" || safeNewsLink("https://evil.example") !== null) {
    throw new Error("Configured discovery source failed the host allowlist check.");
  }
  const response = await fetch(url, {
    method: "GET",
    headers: {
      "User-Agent": "NEXUS-Game-Discovery/1.0",
      "Accept": "application/rss+xml, application/xml, text/xml",
    },
    redirect: "error",
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Google News feed returned HTTP " + response.status);
  const xml = await readBoundedFeed(response);
  if (!/<rss\b/i.test(xml)) throw new Error("Google News returned a non-RSS response.");
  return parseGameNewsFeed(xml, source, observedAt);
}

async function authenticateUser(req: Request): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return { ok: false, status: 401, error: "Authentication required." };
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !anonKey) return { ok: false, status: 503, error: "User-session verification is not configured." };
  try {
    const response = await fetch(new URL("/auth/v1/user", supabaseUrl), {
      method: "GET",
      headers: { "Authorization": authorization, "apikey": anonKey },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, status: 401, error: "Invalid or expired user session." };
    const user = await response.json();
    if (!user || typeof user.id !== "string") return { ok: false, status: 401, error: "User identity could not be verified." };
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, status: 503, error: "Could not verify the user session." };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ ok: false, error: "POST method required." }, 405);

  const auth = await authenticateUser(req);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);

  let input: Record<string, unknown> = {};
  try {
    const value = await req.json();
    if (value && typeof value === "object" && !Array.isArray(value)) input = value;
  } catch {
    return json({ ok: false, error: "Request body must be valid JSON." }, 400);
  }
  if (input.action !== undefined && input.action !== "discover") {
    return json({ ok: false, error: "Only action=discover is supported." }, 400);
  }

  const startedAt = new Date().toISOString();
  const results = await Promise.allSettled(GAME_NEWS_SOURCES.map(source => fetchSource(source, startedAt)));
  const items = new Map<string, ReturnType<typeof parseGameNewsFeed>[number]>();
  const sourceResults: Array<Record<string, unknown>> = [];
  for (let index = 0; index < results.length; index++) {
    const result = results[index];
    const source = GAME_NEWS_SOURCES[index];
    if (result.status === "fulfilled") {
      for (const item of result.value) items.set(item.url, item);
      sourceResults.push({ source: source.id, label: source.label, status: "healthy", items: result.value.length });
    } else {
      sourceResults.push({
        source: source.id,
        label: source.label,
        status: "degraded",
        error: result.reason instanceof Error ? result.reason.message.slice(0, 180) : "Feed unavailable",
      });
    }
  }

  const sorted = [...items.values()].sort((a, b) =>
    (b.published_at || "").localeCompare(a.published_at || "")
  ).slice(0, 60);
  const healthy = sourceResults.filter(source => source.status === "healthy").length;
  if (healthy === 0) {
    return json({
      ok: false,
      error: "No discovery feeds were available. No bot challenge or access restriction was bypassed.",
      observed_at: startedAt,
      sources: sourceResults,
      items: [],
    }, 503);
  }

  return json({
    ok: true,
    service: "NEXUS Web3 Game Discovery",
    user_id: auth.userId,
    observed_at: startedAt,
    items_count: sorted.length,
    unverified_count: sorted.length,
    sources_healthy: healthy,
    sources_total: GAME_NEWS_SOURCES.length,
    sources: sourceResults,
    items: sorted,
    notice: "Public news leads only. Game status, launch date, pre-registration, eligibility and reward terms are unverified until confirmed on the official game website. This endpoint does not create accounts, play games or sign transactions.",
  });
});
