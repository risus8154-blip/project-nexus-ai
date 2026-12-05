import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
// @ts-ignore Shared deterministic analysis module is maintained and Node-tested in /scripts.
import { normalizeGameKnowledge, rankGameStrategies } from "./game-intelligence.mjs";
import { extractOfficialSourceText, isApprovedOfficialSourceUrl } from "./source-research.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_BODY_BYTES = 64 * 1024;
const SOURCES = new Set([
  "official_docs", "official_api", "public_source_code", "licensed_dataset",
  "public_leaderboard", "community_research", "user_observation",
]);

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { ...corsHeaders, "Cache-Control": "no-store" } });
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function safeSlug(value: unknown): string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{1,79}$/.test(value) ? value : "";
}
function safeGameName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function registryAllowsAiAutoplay(registry: Record<string, unknown> | null): boolean {
  return !!registry &&
    registry.active === true &&
    registry.automation_status === "permitted" &&
    Array.isArray(registry.permitted_actions) &&
    registry.permitted_actions.includes("gameplay") &&
    typeof registry.evidence_expires_at === "string" &&
    Date.parse(registry.evidence_expires_at) > Date.now();
}
function sanitizeEvidence(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 500).filter((item): item is Record<string, unknown> => {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim() || !SOURCES.has(String(item.source))) return false;
    if (typeof item.reference !== "string" || item.reference.length > 1000) return false;
    try {
      const url = new URL(item.reference);
      if (url.protocol !== "https:" || url.username || url.password) return false;
    } catch { return false; }
    return typeof item.observedAt === "string" && Number.isFinite(Date.parse(item.observedAt));
  }).map(item => ({
    id: String(item.id).slice(0, 100),
    source: String(item.source),
    reference: String(item.reference),
    observedAt: String(item.observedAt),
    licenseStatus: typeof item.licenseStatus === "string" ? item.licenseStatus.slice(0, 40) : undefined,
  }));
}
async function readBoundedText(req: Request, limit: number): Promise<string> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel("Request body exceeds limit.");
        throw new Error("Request exceeds the 64 KB limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(joined);
}


const MAX_SOURCE_BYTES = 256 * 1024;
const SOURCE_TIMEOUT_MS = 8_000;

async function readBoundedResponse(response: Response, limit: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel("Official source exceeds response limit.");
        throw new Error("Official source exceeded the 256 KB response limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(joined);
}


async function fetchApprovedSource(
  urlValue: unknown,
  officialDomain: string,
  kind: "official_docs" | "official_api",
  observedAt: string,
  gameSlug: string,
) {
  if (typeof urlValue !== "string" || !urlValue) return null;
  if (!isApprovedOfficialSourceUrl(urlValue, officialDomain)) {
    throw new Error("Configured official source failed the HTTPS/domain allowlist check.");
  }
  const url = new URL(urlValue);
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "User-Agent": "NEXUS-Official-Game-Research/1.0",
      "Accept": "text/html, text/plain, application/json, application/xml, text/xml",
    },
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Official source returned HTTP " + response.status);
  const contentType = response.headers.get("content-type") || "";
  if (!/^(text\/|application\/(?:json|xml|[^;]+\+json))/i.test(contentType)) {
    throw new Error("Official source content type is not a supported text format.");
  }
  const raw = await readBoundedResponse(response, MAX_SOURCE_BYTES);
  const excerpt = extractOfficialSourceText(raw, contentType);
  if (!excerpt) throw new Error("Official source returned no readable text.");
  const id = gameSlug + "-" + kind.replace("_", "-");
  return {
    evidence: {
      id, source: kind, reference: url.toString(), observedAt, licenseStatus: "official",
    },
    source: {
      id, kind, reference: url.toString(), contentType: contentType.slice(0, 100),
      bytesRead: new TextEncoder().encode(raw).byteLength, excerpt,
    },
  };
}

function withCors(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    return handler(req);
  };
}

const handler = withSupabase(
  { auth: ["user"] },
  async (req, ctx) => {
    if (req.method !== "POST") return json({ ok: false, error: "POST method required." }, 405);
    if (ctx.authMode !== "user") return json({ ok: false, error: "Sign in is required." }, 401);
    const { data: authData, error: authError } = await ctx.supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (authError || !userId) return json({ ok: false, error: "A valid signed-in user is required." }, 401);
    const admin = ctx.supabaseAdmin;
    if (!admin) return json({ ok: false, error: "Server database context is unavailable." }, 503);

    const declared = Number(req.headers.get("content-length") || 0);
    if (declared > MAX_BODY_BYTES) return json({ ok: false, error: "Request exceeds the 64 KB limit." }, 413);
    let raw = "";
    try { raw = await readBoundedText(req, MAX_BODY_BYTES); }
    catch { return json({ ok: false, error: "Request exceeds the 64 KB limit." }, 413); }
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!isRecord(parsed)) throw new Error("object required");
      body = parsed;
    } catch { return json({ ok: false, error: "A valid JSON object is required." }, 400); }


    if (body.action === "code_review") {
      return json({
        ok: false,
        error: "Out of scope: SDK research for games without verified AI-autoplay gameplay permission is disabled.",
      }, 403);
    }

    if (body.action === "research") {
      const gameSlug = safeSlug(body.game_slug);
      if (!gameSlug) return json({ ok: false, error: "A valid lowercase game_slug is required." }, 400);
      const { data: registry, error: registryError } = await admin
        .from("nexus_game_agent_registry")
        .select("game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,active,automation_status,permitted_actions,evidence_expires_at")
        .eq("game_slug", gameSlug).maybeSingle();
      if (registryError) return json({ ok: false, error: "Could not load approved game source configuration." }, 503);
      if (!registry || typeof registry.official_domain !== "string") {
        return json({ ok: false, error: "No active, reviewed official-source configuration exists for this game yet." }, 404);
      }
      if (!registryAllowsAiAutoplay(registry as Record<string, unknown>)) {
        return json({ ok: false, error: "This game is outside the NEXUS research scope: current official AI-agent gameplay permission is not verified." }, 403);
      }
      const observedAt = new Date().toISOString();
      const configured = [
        { url: registry.official_terms_url, kind: "official_docs" as const },
        { url: registry.official_api_docs_url, kind: "official_api" as const },
      ].filter(item => typeof item.url === "string" && item.url);
      if (!configured.length) return json({ ok: false, error: "No official terms or API documentation URL is configured for this game." }, 404);
      const results = await Promise.allSettled(configured.map(item =>
        fetchApprovedSource(item.url, registry.official_domain, item.kind, observedAt, gameSlug)
      ));
      const sources: Array<Record<string, unknown>> = [];
      const evidence: Array<Record<string, unknown>> = [];
      const failures: string[] = [];
      for (const result of results) {
        if (result.status === "fulfilled" && result.value) {
          sources.push(result.value.source);
          evidence.push(result.value.evidence);
        } else if (result.status === "rejected") {
          failures.push(String(result.reason instanceof Error ? result.reason.message : "Source unavailable").slice(0, 180));
        }
      }
      if (!sources.length) return json({ ok: false, error: "No configured official sources could be read.", failures }, 503);
      return json({
        ok: true,
        service: "NEXUS Official Game Source Research",
        game_slug: gameSlug,
        game_name: registry.game_name,
        observed_at: observedAt,
        evidence,
        sources,
        failures,
        notice: "Read-only official-source excerpts. This does not inspect private game code or player records. Mechanics and permission scope still require explicit review before being marked permitted.",
      });
    }

    if (body.action === "list") {
      const { data: allowedGames, error: allowedError } = await admin.from("nexus_game_agent_registry")
        .select("game_slug")
        .eq("active", true)
        .eq("automation_status", "permitted")
        .contains("permitted_actions", ["gameplay"])
        .gt("evidence_expires_at", new Date().toISOString());
      if (allowedError) return json({ ok: false, error: "Could not load AI-autoplay-eligible games." }, 503);
      const allowedSlugs = (allowedGames || []).map((row: Record<string, unknown>) => String(row.game_slug || "")).filter(Boolean);
      if (!allowedSlugs.length) return json({ ok: true, reports: [] });
      const { data, error } = await admin.from("nexus_game_strategy_reports")
        .select("id,game_slug,game_name,strategy_report,created_at,updated_at")
        .eq("user_id", userId).in("game_slug", allowedSlugs)
        .order("updated_at", { ascending: false }).limit(50);
      if (error) return json({ ok: false, error: "Could not load saved strategy reports." }, 503);
      return json({ ok: true, reports: data || [] });
    }
    if (body.action !== "analyze") return json({ ok: false, error: "Only action=research, action=analyze or action=list is supported." }, 400);

    const gameSlug = safeSlug(body.game_slug);
    const gameName = safeGameName(body.game_name);
    if (!gameSlug || !gameName) return json({ ok: false, error: "A valid game_name and lowercase game_slug are required." }, 400);
    const { data: eligibleRegistry, error: eligibleError } = await admin.from("nexus_game_agent_registry")
      .select("game_slug,official_domain,active,automation_status,permitted_actions,evidence_expires_at")
      .eq("game_slug", gameSlug).maybeSingle();
    if (eligibleError) return json({ ok: false, error: "Could not verify AI-autoplay game eligibility." }, 503);
    if (!registryAllowsAiAutoplay(eligibleRegistry as Record<string, unknown> | null)) {
      return json({ ok: false, error: "This game is outside the NEXUS research scope: current official AI-agent gameplay permission is not verified." }, 403);
    }
    const sourceEvidence = sanitizeEvidence(body.evidence);
    const hasOfficialEvidence = sourceEvidence.some(item =>
      ["official_docs", "official_api"].includes(String(item.source)) &&
      isApprovedOfficialSourceUrl(item.reference, String(eligibleRegistry?.official_domain || ""))
    );
    if (!hasOfficialEvidence) {
      return json({ ok: false, error: "Strategy analysis requires current official game Terms/API evidence from the registered publisher domain." }, 403);
    }
    const mechanics = Array.isArray(body.mechanics) ? body.mechanics.slice(0, 500) : [];
    const observations = Array.isArray(body.observations) ? body.observations.slice(0, 1000) : [];
    if (!sourceEvidence.length || !mechanics.length) {
      return json({ ok: false, error: "At least one traceable HTTPS evidence source and one documented game mechanic are required." }, 400);
    }

    const knowledge = normalizeGameKnowledge({
      gameId: gameSlug,
      evidence: sourceEvidence,
      mechanics,
      observations,
    });
    if (!knowledge.mechanics.length) {
      return json({ ok: false, error: "No valid evidence-backed mechanics were found. Check evidence IDs, dates, durations and values." }, 422);
    }
    const report = rankGameStrategies(knowledge);
    const now = new Date().toISOString();
    const row = {
      user_id: userId,
      game_slug: gameSlug,
      game_name: gameName,
      evidence: sourceEvidence,
      knowledge,
      strategy_report: report,
      updated_at: now,
    };
    const { data, error } = await admin.from("nexus_game_strategy_reports")
      .upsert(row, { onConflict: "user_id,game_slug" })
      .select("id,game_slug,game_name,strategy_report,created_at,updated_at")
      .single();
    if (error) return json({ ok: false, error: "Could not save the strategy report." }, 503);
    return json({
      ok: true,
      service: "NEXUS Game Strategy Intelligence",
      report: data,
      notice: "Evidence-based estimates only. This analysis does not execute gameplay or guarantee game outcomes.",
    });
  },
);

Deno.serve(withCors(handler));
