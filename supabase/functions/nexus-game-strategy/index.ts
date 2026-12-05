import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
// @ts-ignore Shared deterministic analysis module is maintained and Node-tested in /scripts.
import { normalizeGameKnowledge, rankGameStrategies } from "./game-intelligence.mjs";
import { extractOfficialSourceText, isApprovedOfficialSourceUrl, isSupportedOfficialSourceContentType, isLikelyTextDocument } from "./source-research.ts";
import { assessOfficialGameEligibility } from "./eligibility-research.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_BODY_BYTES = 64 * 1024;
const SOURCES = new Set([
  "official_terms", "official_docs", "official_agent_skill", "official_api", "official_rewards",
  "public_source_code", "licensed_dataset", "public_leaderboard", "community_research", "user_observation",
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


const MAX_SOURCE_BYTES = 1024 * 1024;
const SOURCE_TIMEOUT_MS = 12_000;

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
        throw new Error("Official source exceeded the 1 MB response limit.");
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
  additionalDomains: string[],
  additionalPathRules: string[],
  kind: "official_terms" | "official_docs" | "official_agent_skill" | "official_api" | "official_rewards",
  observedAt: string,
  gameSlug: string,
) {
  if (typeof urlValue !== "string" || !urlValue) return null;
  if (!isApprovedOfficialSourceUrl(urlValue, officialDomain, additionalDomains, additionalPathRules)) {
    throw new Error("Configured official source failed the HTTPS/domain allowlist check.");
  }
  const url = new URL(urlValue);
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "User-Agent": "NEXUS-Official-Game-Research/1.0",
      "Accept": "text/html, text/plain, application/json, application/xml, text/xml, application/yaml, text/yaml, application/x-yaml, text/x-yaml",
    },
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Official source returned HTTP " + response.status);
  const contentType = response.headers.get("content-type") || "";
  if (!isSupportedOfficialSourceContentType(contentType, kind, url.pathname)) {
    throw new Error("Official source content type is not a supported text format.");
  }
  const raw = await readBoundedResponse(response, MAX_SOURCE_BYTES);
  if (contentType.split(";")[0].trim().toLowerCase() === "application/octet-stream" && !isLikelyTextDocument(raw)) {
    throw new Error("Publisher OpenAPI response was not readable text.");
  }
  const excerpt = extractOfficialSourceText(raw, contentType);
  if (!excerpt) throw new Error("Official source returned no readable text.");
  const pathToken = url.pathname.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(-44) || "root";
  const id = (gameSlug + "-" + kind.replace("_", "-") + "-" + pathToken).slice(0, 100);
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

async function researchRegistryGame(admin: any, registry: Record<string, any>, observedAt: string) {
  const previousEvidence = isRecord(registry.evidence) ? registry.evidence : {};
  const additionalDomains = Array.isArray(previousEvidence.official_source_domains)
    ? previousEvidence.official_source_domains.filter((value: unknown): value is string => typeof value === "string").slice(0, 10)
    : [];
  const additionalPathRules = Array.isArray(previousEvidence.official_source_paths)
    ? previousEvidence.official_source_paths.filter((value: unknown): value is string => typeof value === "string").slice(0, 10)
    : [];
  // The legacy registry column is NOT proof that a URL is a legal Terms page.
  // Candidate records may explicitly mark the old URL as an agent guide only.
  const formalTermsUrl = previousEvidence.official_terms_verified === false
    ? null
    : registry.official_terms_url;
  const configured = [
    { url: formalTermsUrl, kind: "official_terms" as const },
    { url: previousEvidence.official_agent_docs_url, kind: "official_docs" as const },
    { url: previousEvidence.official_agent_repo_url, kind: "official_docs" as const },
    { url: previousEvidence.official_agent_skill_url, kind: "official_agent_skill" as const },
    { url: registry.official_api_docs_url, kind: "official_api" as const },
    { url: previousEvidence.official_reward_docs_url, kind: "official_rewards" as const },
  ].filter(item => typeof item.url === "string" && item.url);
  if (!configured.length) {
    return { game_slug: registry.game_slug, game_name: registry.game_name, ok: false, error: "No official Terms, agent API, OpenAPI or reward documentation URL is configured." };
  }
  const results = await Promise.allSettled(configured.map(item =>
    fetchApprovedSource(item.url, String(registry.official_domain || ""), additionalDomains, additionalPathRules, item.kind, observedAt, String(registry.game_slug || ""))
  ));
  const sources: Array<Record<string, unknown>> = [];
  const evidence: Array<Record<string, unknown>> = [];
  const failures: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled" && result.value) {
      sources.push(result.value.source);
      evidence.push(result.value.evidence);
    } else if (result.status === "rejected") {
      failures.push(String(result.reason instanceof Error ? result.reason.message : "Official source unavailable").slice(0, 180));
    }
  }
  if (!sources.length) {
    return { game_slug: registry.game_slug, game_name: registry.game_name, ok: false, error: "No configured official source could be read.", failures };
  }
  const assessment = assessOfficialGameEligibility(sources.map((source: any) => ({
    kind: source.kind,
    reference: source.reference,
    excerpt: source.excerpt,
  })));
  const report = {
    checked_at: observedAt,
    official_domain: registry.official_domain,
    terms_url: formalTermsUrl || null,
    agent_docs_url: previousEvidence.official_agent_docs_url || null,
    agent_repo_url: previousEvidence.official_agent_repo_url || null,
    agent_skill_url: previousEvidence.official_agent_skill_url || null,
    api_url: registry.official_api_docs_url || null,
    reward_docs_url: previousEvidence.official_reward_docs_url || null,
    source_domains: [String(registry.official_domain || ""), ...additionalDomains],
    source_path_rules: additionalPathRules,
    registration_adapter_status: String(previousEvidence.registration_adapter_status || "not_installed_game_specific_adapter_required"),
    oauth_client_status: String(previousEvidence.oauth_client_status || "publisher_oauth_client_configuration_required_if_supported"),
    assessment,
    evidence,
    failures,
  };
  // Only a prohibition located in a separately configured formal Terms URL
  // can revoke an already-permitted gameplay integration. Marketing pages or
  // API examples are surfaced as warnings and never change permission status.
  const gameplayPermissionRevoked = assessment.prohibition_confirmed_in_terms === true;
  const registryUpdate: Record<string, unknown> = {
    evidence: {
      ...previousEvidence,
      latest_official_research: report,
      latest_official_source_snapshots: sources.map((source: any) => ({
        kind: String(source.kind),
        reference: String(source.reference),
        observed_at: observedAt,
        content_type: String(source.contentType || "").slice(0, 100),
        excerpt: String(source.excerpt || "").slice(0, 4000),
      })),
    },
    evidence_checked_at: observedAt,
    updated_at: observedAt,
  };
  if (gameplayPermissionRevoked) {
    registryUpdate.active = false;
    registryUpdate.automation_status = "read_only";
    registryUpdate.permitted_actions = ["read_status"];
  }
  const { error: saveError } = await admin.from("nexus_game_agent_registry")
    .update(registryUpdate)
    .eq("game_slug", registry.game_slug);
  return {
    ok: !saveError,
    game_slug: registry.game_slug,
    game_name: registry.game_name,
    observed_at: observedAt,
    assessment,
    registration_adapter_status: report.registration_adapter_status,
    oauth_client_status: report.oauth_client_status,
    gameplay_permission_revoked: gameplayPermissionRevoked,
    evidence,
    sources: sources.map((source: any) => ({ ...source, excerpt: String(source.excerpt || "").slice(0, 4000) })),
    failures,
    persistence_error: saveError ? "Official research could not be persisted to the registry." : null,
  };
}

async function researchAllEligibleGames(admin: any) {
  const now = new Date().toISOString();
  const { data: games, error } = await admin.from("nexus_game_agent_registry")
    .select("game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,automation_status,permitted_actions,active,evidence,evidence_expires_at")
    .eq("active", true)
    .eq("automation_status", "permitted")
    .contains("permitted_actions", ["gameplay"])
    .gt("evidence_expires_at", now)
    .order("game_name", { ascending: true })
    .limit(10);
  if (error) throw new Error("Could not load currently eligible AI-autoplay game registry.");
  const rows = Array.isArray(games) ? games : [];
  const reports = await Promise.all(rows.map((game: Record<string, any>) =>
    researchRegistryGame(admin, game, new Date().toISOString())
  ));
  return {
    ok: true,
    checked_at: new Date().toISOString(),
    eligible_games_found: rows.length,
    reports,
    note: "Only active crypto/Web3 games with current, explicit NEXUS AI-gameplay permission are researched. News leads, read-only games and unknown bot policies are excluded. Research results never change permission status automatically.",
  };
}

async function researchAutoplayCandidates(admin: any) {
  const { data: games, error } = await admin.from("nexus_game_agent_registry")
    .select("game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,automation_status,permitted_actions,active,evidence,evidence_expires_at")
    .order("game_name", { ascending: true })
    .limit(50);
  if (error) throw new Error("Could not load crypto/Web3 AI-autoplay research candidates.");
  const candidates = (Array.isArray(games) ? games : []).filter((game: Record<string, any>) =>
    isRecord(game.evidence) && game.evidence.ai_autoplay_candidate === true
  ).slice(0, 20);
  const reports = await Promise.all(candidates.map((game: Record<string, any>) =>
    researchRegistryGame(admin, game, new Date().toISOString())
  ));
  return {
    ok: true,
    checked_at: new Date().toISOString(),
    candidates_found: candidates.length,
    reports,
    note: "This action researches only explicitly marked crypto/Web3 AI-autoplay candidates. It does not create accounts, grant gameplay permission, link wallets, configure OAuth, or run gameplay.",
  };
}

function withCors(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    return handler(req);
  };
}

const handler = withSupabase(
  { auth: ["user", "secret"] },
  async (req, ctx) => {
    if (req.method !== "POST") return json({ ok: false, error: "POST method required." }, 405);
    const isServiceCall = ctx.authMode === "secret";
    if (!isServiceCall && ctx.authMode !== "user") return json({ ok: false, error: "Sign in is required." }, 401);
    let userId: string | null = null;
    if (!isServiceCall) {
      const { data: authData, error: authError } = await ctx.supabase.auth.getUser();
      userId = authData?.user?.id || null;
      if (authError || !userId) return json({ ok: false, error: "A valid signed-in user is required." }, 401);
    }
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

    if (body.action === "research_all") {
      try {
        const result = await researchAllEligibleGames(admin);
        return json({ ...result, service: "NEXUS Official Crypto/Web3 AI-autoplay Research" });
      } catch (error) {
        return json({ ok: false, error: error instanceof Error ? error.message : "Eligible-game research failed." }, 503);
      }
    }

    if (body.action === "research_candidates") {
      try {
        const result = await researchAutoplayCandidates(admin);
        return json({ ...result, service: "NEXUS Crypto/Web3 AI-autoplay Candidate Research" });
      } catch (error) {
        return json({ ok: false, error: error instanceof Error ? error.message : "Candidate research failed." }, 503);
      }
    }

    if (body.action === "research_candidate") {
      const gameSlug = safeSlug(body.game_slug);
      if (!gameSlug) return json({ ok: false, error: "A valid lowercase game_slug is required." }, 400);
      const { data: candidate, error: candidateError } = await admin
        .from("nexus_game_agent_registry")
        .select("game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,active,automation_status,permitted_actions,evidence,evidence_expires_at")
        .eq("game_slug", gameSlug).maybeSingle();
      if (candidateError) return json({ ok: false, error: "Could not load the selected research candidate." }, 503);
      if (!candidate || !isRecord(candidate.evidence) || candidate.evidence.ai_autoplay_candidate !== true) {
        return json({ ok: false, error: "This game is not marked as a crypto/Web3 AI-autoplay research candidate." }, 403);
      }
      const result = await researchRegistryGame(admin, candidate as Record<string, any>, new Date().toISOString());
      if (!result.ok) return json({ ...result, service: "NEXUS Official Game Candidate Research" }, 503);
      return json({
        ...result,
        service: "NEXUS Official Game Candidate Research",
        notice: "Read-only publisher-source research only. This does not approve gameplay, register a new account, connect OAuth, or execute a game action.",
      });
    }

    if (body.action === "research") {
      const gameSlug = safeSlug(body.game_slug);
      if (!gameSlug) return json({ ok: false, error: "A valid lowercase game_slug is required." }, 400);
      const { data: registry, error: registryError } = await admin
        .from("nexus_game_agent_registry")
        .select("game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,active,automation_status,permitted_actions,evidence,evidence_expires_at")
        .eq("game_slug", gameSlug).maybeSingle();
      if (registryError) return json({ ok: false, error: "Could not load approved game source configuration." }, 503);
      if (!registry || typeof registry.official_domain !== "string") {
        return json({ ok: false, error: "No active, reviewed official-source configuration exists for this game yet." }, 404);
      }
      if (!registryAllowsAiAutoplay(registry as Record<string, unknown>)) {
        return json({ ok: false, error: "This game is outside the NEXUS research scope: current official AI-agent gameplay permission is not verified." }, 403);
      }
      const result = await researchRegistryGame(admin, registry as Record<string, any>, new Date().toISOString());
      if (!result.ok) return json({ ...result, service: "NEXUS Official Game Source Research" }, 503);
      return json({
        ...result,
        service: "NEXUS Official Game Source Research",
        notice: "Read-only publisher-domain research. Eligibility triage is conservative; rewards, withdrawability and exact allowed actions are never assumed from a news lead.",
      });
    }

    if (body.action === "list") {
      if (!userId) return json({ ok: false, error: "A signed-in user is required to load private reports." }, 401);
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
    if (body.action !== "analyze") return json({ ok: false, error: "Only action=research, action=research_candidate, action=research_all, action=research_candidates, action=analyze or action=list is supported." }, 400);
    if (!userId || isServiceCall) return json({ ok: false, error: "A signed-in user is required for private strategy analysis." }, 401);

    const gameSlug = safeSlug(body.game_slug);
    const gameName = safeGameName(body.game_name);
    if (!gameSlug || !gameName) return json({ ok: false, error: "A valid game_name and lowercase game_slug are required." }, 400);
    const { data: eligibleRegistry, error: eligibleError } = await admin.from("nexus_game_agent_registry")
      .select("game_slug,official_domain,active,automation_status,permitted_actions,evidence,evidence_expires_at")
      .eq("game_slug", gameSlug).maybeSingle();
    if (eligibleError) return json({ ok: false, error: "Could not verify AI-autoplay game eligibility." }, 503);
    if (!registryAllowsAiAutoplay(eligibleRegistry as Record<string, unknown> | null)) {
      return json({ ok: false, error: "This game is outside the NEXUS research scope: current official AI-agent gameplay permission is not verified." }, 403);
    }
    const sourceEvidence = sanitizeEvidence(body.evidence);
    const allowedExtraDomains = Array.isArray((eligibleRegistry as Record<string, any> | null)?.evidence?.official_source_domains)
      ? (eligibleRegistry as Record<string, any>).evidence.official_source_domains.filter((value: unknown): value is string => typeof value === "string").slice(0, 10)
      : [];
    const allowedExtraPaths = Array.isArray((eligibleRegistry as Record<string, any> | null)?.evidence?.official_source_paths)
      ? (eligibleRegistry as Record<string, any>).evidence.official_source_paths.filter((value: unknown): value is string => typeof value === "string").slice(0, 10)
      : [];
    const hasOfficialEvidence = sourceEvidence.some(item =>
      ["official_terms", "official_docs", "official_agent_skill", "official_api", "official_rewards"].includes(String(item.source)) &&
      isApprovedOfficialSourceUrl(item.reference, String(eligibleRegistry?.official_domain || ""), allowedExtraDomains, allowedExtraPaths)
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
