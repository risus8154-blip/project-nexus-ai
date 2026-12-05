import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
import {
  GAME_NEWS_SOURCES,
  cryptoAutoplayResearchSignal,
  parseGameNewsFeed,
  readBoundedFeed,
  withGameDiscoveryCors,
} from "./discovery.ts";

const FEED_TIMEOUT_MS = 9_000;
const MAX_STORED_ITEMS = 60;
const USER_SCAN_COOLDOWN_MS = 5 * 60 * 1000;

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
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

async function fetchSource(
  source: typeof GAME_NEWS_SOURCES[number],
  observedAt: string,
) {
  const url = feedUrl(source.query);
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "news.google.com") {
    throw new Error("Configured discovery source failed the host allowlist check.");
  }
  const response = await fetch(url, {
    method: "GET",
    headers: {
      "User-Agent": "NEXUS-Game-Discovery/1.1",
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

type AdminClient = {
  from: (table: string) => any;
};

function mapStoredItem(row: Record<string, unknown>, intake?: Record<string, unknown>) {
  const title = String(row.title || "");
  const snippet = String(row.snippet || "");
  return {
    id: String(row.id),
    title,
    url: String(row.source_url || ""),
    snippet,
    autoplay_signal: cryptoAutoplayResearchSignal(title, snippet),
    autoplay_policy_status: "official_review_required",
    candidate_intake_status: typeof intake?.intake_state === "string"
      ? intake.intake_state
      : "pending_queue_sync",
    publisher: String(row.publisher || ""),
    published_at: row.published_at ? String(row.published_at) : null,
    candidate_stage: String(row.candidate_stage || "news"),
    evidence_terms: Array.isArray(row.evidence_terms) ? row.evidence_terms : [],
    verification_status: String(row.verification_status || "unverified"),
    source_name: String(row.source_name || ""),
    observed_at: String(row.observed_at || row.last_seen_at || ""),
  };
}

async function loadStoredItems(admin: AdminClient) {
  const { data, error } = await admin
    .from("nexus_game_discoveries")
    .select("id,title,source_url,snippet,publisher,published_at,candidate_stage,evidence_terms,verification_status,source_name,observed_at,last_seen_at")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("last_seen_at", { ascending: false })
    .limit(MAX_STORED_ITEMS);
  if (error) throw new Error("Could not load stored game discoveries: " + error.message);
  const filtered = (data || []).filter((row: Record<string, unknown>) =>
    cryptoAutoplayResearchSignal(String(row.title || ""), String(row.snippet || "")) !== null
  );
  if (!filtered.length) return [];
  const ids = filtered.map((row: Record<string, unknown>) => Number(row.id))
    .filter((id: number) => Number.isSafeInteger(id) && id > 0);
  const { data: intakeRows, error: intakeError } = await admin
    .from("nexus_game_candidate_intake")
    .select("discovery_id,intake_state")
    .in("discovery_id", ids);
  if (intakeError) throw new Error("Could not load official-source candidate intake status: " + intakeError.message);
  const intakeById = new Map<number, Record<string, unknown>>();
  for (const intake of intakeRows || []) {
    const id = Number(intake.discovery_id);
    if (Number.isSafeInteger(id)) intakeById.set(id, intake);
  }
  return filtered.map((row: Record<string, unknown>) =>
    mapStoredItem(row, intakeById.get(Number(row.id)))
  );
}

async function enqueueCandidateIntake(admin: AdminClient, sourceUrls: string[], observedAt: string): Promise<number> {
  const urls = [...new Set(sourceUrls)].filter((value) => typeof value === "string" && value.startsWith("https://")).slice(0, MAX_STORED_ITEMS);
  if (!urls.length) return 0;
  const { data: leads, error: readError } = await admin
    .from("nexus_game_discoveries")
    .select("id,title,source_url,snippet,publisher,candidate_stage,source_name,created_at")
    .in("source_url", urls);
  if (readError) throw new Error("Could not load discovery leads for official-source intake: " + readError.message);
  const rows = (leads || []).flatMap((lead: Record<string, unknown>) => {
    const title = String(lead.title || "");
    const snippet = String(lead.snippet || "");
    const signal = cryptoAutoplayResearchSignal(title, snippet);
    const discoveryId = Number(lead.id);
    if (!signal || !Number.isSafeInteger(discoveryId) || discoveryId <= 0) return [];
    return [{
      discovery_id: discoveryId,
      lead_title: title.slice(0, 260),
      publisher: String(lead.publisher || "").slice(0, 120),
      news_source_url: String(lead.source_url || ""),
      snippet: snippet.slice(0, 2000),
      source_feed: String(lead.source_name || "").slice(0, 160),
      candidate_stage: ["prereg_candidate", "upcoming_candidate", "live_beta_candidate"].includes(String(lead.candidate_stage))
        ? String(lead.candidate_stage) : "news",
      autoplay_signal: signal,
      first_seen_at: typeof lead.created_at === "string" ? lead.created_at : observedAt,
      last_seen_at: observedAt,
    }];
  });
  if (!rows.length) return 0;
  const { error: insertError } = await admin
    .from("nexus_game_candidate_intake")
    .upsert(rows, { onConflict: "discovery_id", ignoreDuplicates: true });
  if (insertError) throw new Error("Could not enqueue candidate leads for official-source verification: " + insertError.message);
  const { error: refreshError } = await admin
    .from("nexus_game_candidate_intake")
    .update({ last_seen_at: observedAt })
    .in("discovery_id", rows.map((row: Record<string, unknown>) => row.discovery_id));
  if (refreshError) throw new Error("Could not refresh candidate intake timestamps: " + refreshError.message);
  return rows.length;
}

async function countCandidateIntake(admin: AdminClient): Promise<number> {
  const { count, error } = await admin
    .from("nexus_game_candidate_intake")
    .select("id", { count: "exact", head: true })
    .in("intake_state", [
      "awaiting_official_source_verification",
      "official_sources_found",
      "research_in_progress",
    ]);
  if (error) throw new Error("Could not count open candidate intake work: " + error.message);
  return Number(count || 0);
}

async function recordRun(
  admin: AdminClient,
  values: {
    triggerType: "user" | "cron";
    userId: string | null;
    runStatus: "healthy" | "degraded";
    sourcesHealthy: number;
    itemsFound: number;
    itemsUpserted: number;
    itemsSeen: number;
    startedAt: string;
    completedAt: string;
    sourceResults: Array<Record<string, unknown>>;
  },
) {
  const { error } = await admin.from("nexus_game_discovery_runs").insert({
    trigger_type: values.triggerType,
    triggered_by_user_id: values.userId,
    run_status: values.runStatus,
    sources_total: GAME_NEWS_SOURCES.length,
    sources_healthy: values.sourcesHealthy,
    items_found: values.itemsFound,
    items_upserted: values.itemsUpserted,
    items_seen: values.itemsSeen,
    started_at: values.startedAt,
    completed_at: values.completedAt,
    source_results: values.sourceResults,
  });
  if (error) throw new Error("Could not record game discovery run: " + error.message);
}

const authenticatedHandler = withSupabase(
  // User sessions and the pre-existing server-to-server Cron key are both
  // verified by @supabase/server. Platform verify_jwt must be disabled only
  // so the wrapper can validate the secret-key path as well.
  { auth: ["user", "secret"] },
  async (req, ctx) => {
      if (req.method !== "POST") {
        return json({ ok: false, error: "POST method required." }, 405);
      }

      const admin = ctx.supabaseAdmin as AdminClient;
      if (!admin) {
        return json({ ok: false, error: "Server database context is unavailable." }, 503);
      }

      const triggerType = ctx.authMode === "secret" ? "cron" : "user";
      const userId = triggerType === "user" && typeof ctx.userClaims?.id === "string"
        ? ctx.userClaims.id
        : null;
      if (triggerType === "user" && !userId) {
        return json({ ok: false, error: "Verified user identity is unavailable." }, 401);
      }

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

      // Prevent repeated manual scans from causing avoidable feed traffic.
      // Scheduled secret-key calls are not subject to the per-user cooldown.
      if (triggerType === "user" && userId) {
        const cooldownSince = new Date(Date.now() - USER_SCAN_COOLDOWN_MS).toISOString();
        const recent = await admin
          .from("nexus_game_discovery_runs")
          .select("id,completed_at")
          .eq("trigger_type", "user")
          .eq("triggered_by_user_id", userId)
          .gte("completed_at", cooldownSince)
          .order("completed_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (recent.error) {
          return json({ ok: false, error: "Could not check discovery scan cooldown." }, 503);
        }
        if (recent.data) {
          try {
            const cachedItems = await loadStoredItems(admin);
            const candidateIntakeCount = await countCandidateIntake(admin);
            return json({
              ok: true,
              service: "NEXUS Web3 Game Discovery",
              cached: true,
              cooldown_seconds: Math.ceil(USER_SCAN_COOLDOWN_MS / 1000),
              observed_at: recent.data.completed_at,
              items_count: cachedItems.length,
              candidate_intake_count: candidateIntakeCount,
              items: cachedItems,
              notice: "Cached public news leads are now tracked in a persistent official-source verification queue. Queue status is not publisher permission and never enables signup or gameplay.",
            });
          } catch (error) {
            return json({ ok: false, error: error instanceof Error ? error.message : "Could not load cached game leads." }, 503);
          }
        }
      }

      const startedAt = new Date().toISOString();
      const results = await Promise.allSettled(
        GAME_NEWS_SOURCES.map(source => fetchSource(source, startedAt)),
      );
      const items = new Map<string, ReturnType<typeof parseGameNewsFeed>[number]>();
      const sourceResults: Array<Record<string, unknown>> = [];
      let sourcesHealthy = 0;

      for (let index = 0; index < results.length; index++) {
        const result = results[index];
        const source = GAME_NEWS_SOURCES[index];
        if (result.status === "fulfilled") {
          sourcesHealthy++;
          for (const item of result.value) items.set(item.url, item);
          sourceResults.push({
            source: source.id,
            label: source.label,
            status: "healthy",
            items: result.value.length,
          });
        } else {
          sourceResults.push({
            source: source.id,
            label: source.label,
            status: "degraded",
            error: result.reason instanceof Error
              ? result.reason.message.slice(0, 180)
              : "Feed unavailable",
          });
        }
      }

      const discovered = [...items.values()].sort((a, b) =>
        (b.published_at || "").localeCompare(a.published_at || "")
      ).slice(0, MAX_STORED_ITEMS);

      let itemsUpserted = 0;
      if (discovered.length > 0) {
        const rows = discovered.map(item => ({
          external_id: item.id,
          title: item.title,
          source_url: item.url,
          snippet: item.snippet,
          publisher: item.publisher,
          published_at: item.published_at,
          candidate_stage: item.candidate_stage,
          evidence_terms: item.evidence_terms,
          verification_status: "unverified",
          source_name: item.source_name,
          observed_at: startedAt,
          last_seen_at: startedAt,
        }));

        const inserted = await admin
          .from("nexus_game_discoveries")
          .upsert(rows, {
            onConflict: "source_url",
            ignoreDuplicates: true,
          })
          .select("id");
        if (inserted.error) {
          return json({ ok: false, error: "Could not store game discovery leads: " + inserted.error.message.slice(0, 240) }, 503);
        }
        itemsUpserted = inserted.data?.length || 0;

        // Refresh only last_seen_at on conflicts. Do not overwrite verified
        // status, editorial notes, eligibility or other enriched fields.
        const refreshed = await admin
          .from("nexus_game_discoveries")
          .update({ last_seen_at: startedAt })
          .in("source_url", discovered.map(item => item.url));
        if (refreshed.error) {
          return json({ ok: false, error: "Could not refresh discovery timestamps." }, 503);
        }
      }

      let candidatesQueued = 0;
      if (discovered.length > 0) {
        try {
          candidatesQueued = await enqueueCandidateIntake(admin, discovered.map(item => item.url), startedAt);
        } catch (error) {
          return json({
            ok: false,
            error: error instanceof Error ? error.message.slice(0, 300) : "Could not persist official-source candidate intake.",
          }, 503);
        }
      }

      const completedAt = new Date().toISOString();
      try {
        await recordRun(admin, {
          triggerType,
          userId,
          runStatus: sourcesHealthy > 0 ? "healthy" : "degraded",
          sourcesHealthy,
          itemsFound: discovered.length,
          itemsUpserted,
          itemsSeen: discovered.length,
          startedAt,
          completedAt,
          sourceResults,
        });
        const storedItems = await loadStoredItems(admin);
        const candidateIntakeCount = await countCandidateIntake(admin);
        if (sourcesHealthy === 0 && storedItems.length === 0) {
          return json({
            ok: false,
            error: "No discovery feeds were available. No bot challenge or access restriction was bypassed.",
            observed_at: completedAt,
            sources: sourceResults,
            items: [],
          }, 503);
        }
        return json({
          ok: true,
          service: "NEXUS Web3 Game Discovery",
          trigger_type: triggerType,
          observed_at: completedAt,
          items_count: storedItems.length,
          candidate_intake_count: candidateIntakeCount,
          candidates_queued_this_scan: candidatesQueued,
          sources_healthy: sourcesHealthy,
          sources_total: GAME_NEWS_SOURCES.length,
          items_upserted: itemsUpserted,
          sources: sourceResults,
          items: storedItems,
          notice: "Public news leads are automatically placed in a persistent official-source verification queue. News signals do not prove publisher permission, rewards, signup/login support or gameplay eligibility. No account is created and no game action is executed from a news lead.",
        });
      } catch (error) {
        return json({
          ok: false,
          error: error instanceof Error ? error.message.slice(0, 300) : "Could not complete discovery run.",
        }, 503);
      }
  },
);

export default {
  fetch: withGameDiscoveryCors(authenticatedHandler),
};
