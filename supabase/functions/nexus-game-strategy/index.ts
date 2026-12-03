import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
// @ts-ignore Shared deterministic analysis module is maintained and Node-tested in /scripts.
import { normalizeGameKnowledge, rankGameStrategies } from "../../../scripts/nexus-game-intelligence.mjs";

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

    if (body.action === "list") {
      const { data, error } = await admin.from("nexus_game_strategy_reports")
        .select("id,game_slug,game_name,strategy_report,created_at,updated_at")
        .eq("user_id", userId).order("updated_at", { ascending: false }).limit(50);
      if (error) return json({ ok: false, error: "Could not load saved strategy reports." }, 503);
      return json({ ok: true, reports: data || [] });
    }
    if (body.action !== "analyze") return json({ ok: false, error: "Only action=analyze or action=list is supported." }, 400);

    const gameSlug = safeSlug(body.game_slug);
    const gameName = safeGameName(body.game_name);
    if (!gameSlug || !gameName) return json({ ok: false, error: "A valid game_name and lowercase game_slug are required." }, 400);
    const sourceEvidence = sanitizeEvidence(body.evidence);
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

Deno.serve(handler);
