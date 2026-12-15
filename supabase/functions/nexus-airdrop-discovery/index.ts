
// ============================================================
// NEXUS AI — Public Crypto Opportunity Discovery Collector V1.2
//
// Edge Function: nexus-airdrop-discovery
// Authentication: Supabase Secret API key in apikey header
//
// V1.2 Improvements:
// 1. Never overwrite existing campaign verification/enrichment.
// 2. Insert new discoveries with ignoreDuplicates.
// 3. Refresh only last_seen_at for existing campaigns.
// 4. Bound RSS response size while streaming.
// 5. Preserve source allowlist and redirect protection.
// 6. Improve counters: inserted, refreshed and seen.
// 7. Keep RSS-derived records unverified.
// 8. Never perform quests, wallet actions or transactions.
// ============================================================

import { withSupabase } from "npm:@supabase/server@1";

// ============================================================
// CONFIGURATION
// ============================================================

const MAX_FEED_BYTES = 1_500_000;
const MAX_ITEMS_PER_FEED = 35;
const MAX_TOTAL_ITEMS = 180;
const MAX_SOURCES = 30;

const ALLOWED_HOSTS = new Set([
  "news.google.com",
  "cointelegraph.com",
  "www.coindesk.com",
  "coindesk.com",
  "www.theblock.co",
  "theblock.co",
]);

const USER_AGENT = "NEXUS-Airdrop-Discovery/1.2";

const RELEVANCE_TERMS = [
  "airdrop",
  "token claim",
  "claim window",
  "snapshot",
  "testnet",
  "points program",
  "points campaign",
  "incentivized testnet",
  "retroactive",
  "quest",
  "learn and earn",
  "learn-to-earn",
  "bounty",
  "bug bounty",
  "ambassador",
  "depin",
  "node rewards",
  "validator rewards",
  "launchpool",
  "megadrop",
  "hodler airdrops",
  "token reward",
  "reward campaign",
  "incentive program",
  "token distribution",
  "rewards campaign",
];


// ============================================================
// TYPES
// ============================================================

type FeedItem = {
  title: string;
  link: string;
  description: string;
  date: string;
  publisher: string;
};

type FeedSource = {
  id: string;
  source_code: string;
  display_name: string;
  feed_url: string;
  enabled: boolean;
};


// ============================================================
// XML HELPERS
// ============================================================

function decodeXml(value: string): string {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (match, number) => {
      const code = Number(number);

      if (
        Number.isInteger(code) &&
        code >= 0 &&
        code <= 0x10ffff
      ) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return match;
        }
      }

      return match;
    })
    .replace(/\s+/g, " ")
    .trim();
}


function getTag(block: string, tag: string): string {
  const safeTag = tag.replace(/[^a-zA-Z0-9:_-]/g, "");

  if (!safeTag) return "";

  const pattern = new RegExp(
    `<${safeTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${safeTag}>`,
    "i",
  );

  const match = block.match(pattern);

  return match
    ? decodeXml(match[1]).slice(0, 5000)
    : "";
}


// ============================================================
// RSS / ATOM PARSER
// ============================================================

function parseFeedItems(xml: string): FeedItem[] {
  const blocks =
    xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];

  const result: FeedItem[] = [];

  for (const block of blocks.slice(0, MAX_ITEMS_PER_FEED)) {
    let link = getTag(block, "link");

    // Atom feeds commonly use <link href="..."/>
    // instead of <link>URL</link>.
    if (!link) {
      const hrefMatch = block.match(
        /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i,
      );

      if (hrefMatch) {
        link = decodeXml(hrefMatch[1]);
      }
    }

    const sourceMatch = block.match(
      /<source\b[^>]*>([\s\S]*?)<\/source>/i,
    );

    const item: FeedItem = {
      title: getTag(block, "title"),
      link,
      description:
        getTag(block, "description") ||
        getTag(block, "summary") ||
        getTag(block, "content:encoded"),
      date:
        getTag(block, "pubDate") ||
        getTag(block, "published") ||
        getTag(block, "updated"),
      publisher: sourceMatch
        ? decodeXml(sourceMatch[1])
        : "",
    };

    if (item.title && item.link) {
      result.push(item);
    }
  }

  return result;
}


// ============================================================
// URL SECURITY
// ============================================================

function safeHttpsUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);

    if (parsed.protocol !== "https:") return null;

    if (parsed.username || parsed.password) return null;

    return parsed.toString().slice(0, 1800);
  } catch {
    return null;
  }
}


function isAllowedFeedHost(raw: string): boolean {
  try {
    const parsed = new URL(raw);

    return (
      parsed.protocol === "https:" &&
      ALLOWED_HOSTS.has(parsed.hostname)
    );
  } catch {
    return false;
  }
}


// ============================================================
// OPPORTUNITY FILTER
// ============================================================

function matchesOpportunity(text: string): boolean {
  const normalized = text.toLowerCase();

  return RELEVANCE_TERMS.some((term) =>
    normalized.includes(term)
  );
}


function categoryOf(text: string): string {
  const normalized = text.toLowerCase();

  if (
    /launchpool|megadrop|hodler airdrop|exchange reward/.test(normalized)
  ) {
    return "Launchpool / Exchange Reward";
  }

  if (
    /bug bounty|security bounty|bounty program|bug-bounty/.test(normalized)
  ) {
    return "Bounty / Bug Bounty";
  }

  if (
    /depin|node operator|run a node|validator|ambassador/.test(normalized)
  ) {
    return "DePIN / Node / Ambassador";
  }

  if (
    /testnet|points program|incentivized testnet|snapshot|retroactive/.test(normalized)
  ) {
    return "Testnet / Points";
  }

  if (
    /quest|learn.to.earn|learn and earn|task campaign|galxe|zealy|intract|layer3|questn/.test(normalized)
  ) {
    return "Quest / Learn-to-Earn";
  }

  if (
    /airdrop|token claim|claim window|claim live|token distribution/.test(normalized)
  ) {
    return "Airdrop / Claim";
  }

  return "Other Crypto Reward";
}


// ============================================================
// GENERAL HELPERS
// ============================================================

function dateToIso(raw: string): string | null {
  if (!raw) return null;

  const timestamp = Date.parse(raw);

  if (!Number.isFinite(timestamp)) return null;

  return new Date(timestamp).toISOString();
}


function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;

  return String(error);
}


// ============================================================
// BOUNDED RESPONSE READER
//
// Prevents an oversized feed from being fully buffered in memory.
// ============================================================

async function readBoundedResponse(
  response: Response,
  maxBytes: number,
): Promise<string> {
  if (!response.body) {
    throw new Error("Feed response body is empty.");
  }

  const reader = response.body.getReader();

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      if (!value) continue;

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel("Feed exceeds configured size limit.");

        throw new Error("Feed exceeds the size limit.");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);

  let offset = 0;

  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(combined);
}


// ============================================================
// FEED FETCHER
// ============================================================

async function readFeed(feedUrl: string): Promise<string> {
  if (!isAllowedFeedHost(feedUrl)) {
    throw new Error("Feed host is not on the allowlist.");
  }

  const response = await fetch(feedUrl, {
    method: "GET",

    headers: {
      "User-Agent": USER_AGENT,
      "Accept":
        "application/rss+xml, application/atom+xml, application/xml, text/xml",
    },

    // Do not follow redirects to arbitrary hosts.
    redirect: "error",

    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error("Feed HTTP " + response.status);
  }

  const declaredLength = Number(
    response.headers.get("content-length") || 0,
  );

  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_FEED_BYTES
  ) {
    throw new Error("Feed exceeds the size limit.");
  }

  const xml = await readBoundedResponse(
    response,
    MAX_FEED_BYTES,
  );

  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) {
    throw new Error("Response is not an RSS or Atom feed.");
  }

  return xml;
}


// ============================================================
// CAMPAIGN DISCOVERY ROW
//
// These default values are used ONLY for new records.
// Existing campaign records are never overwritten.
// ============================================================

function buildCampaignRow(
  source: FeedSource,
  item: FeedItem,
  link: string,
  checkedAt: string,
): Record<string, unknown> {
  const externalId = link
    .replace(/#.*$/, "")
    .slice(0, 1800);

  const combined = (
    item.title + " " + item.description
  ).slice(0, 5000);

  return {
    source_id: source.id,

    external_campaign_id: externalId,

    slug: externalId.slice(-180),

    project_name: item.title.slice(0, 240),

    campaign_url: link,

    announcement_url: link,

    campaign_status: "discovered",

    verification_status: "unverified",

    risk_flags: [
      "rss_or_news_lead",
      "official_project_confirmation_required",
    ],

    reward_description:
      "Reward, eligibility and claim status are not verified.",

    source_published_at: dateToIso(item.date),

    last_seen_at: checkedAt,

    source_payload: {
      description: item.description.slice(0, 3500),

      publisher:
        item.publisher || source.display_name,

      feed_source: source.source_code,

      category: categoryOf(combined),

      verification_note:
        "Discovery lead only. Verify through the project's official site before acting.",
    },

    is_published: true,

    updated_at: checkedAt,
  };
}


// ============================================================
// SAFE CAMPAIGN SAVE
//
// CRITICAL V1.2 FIX:
//
// - New rows are inserted.
// - Conflicting rows are ignored during insertion.
// - Existing rows receive ONLY last_seen_at updates.
// - verification_status is never reset.
// - campaign_status is never reset.
// - risk_flags are never reset.
// - official_url is never reset.
// - reward_description is never reset.
// - eligibility_summary is never reset.
// - requirements_summary is never reset.
// - risk_score is never reset.
// - estimated costs and times are never reset.
// ============================================================

async function saveCampaignRows(
  admin: any,
  source: FeedSource,
  rows: Record<string, unknown>[],
  checkedAt: string,
) {
  if (!rows.length) {
    return {
      inserted: 0,
      existingRefreshed: 0,
      seen: 0,
    };
  }

  const externalIds = [
    ...new Set(
      rows.map((row) =>
        String(row.external_campaign_id)
      ),
    ),
  ];

  // First: insert only genuinely new campaigns.
  // Existing unique conflicts are ignored.
  const insertResult = await admin
    .from("airdrop_campaigns")
    .upsert(rows, {
      onConflict: "source_id,external_campaign_id",
      ignoreDuplicates: true,
    })
    .select("id");

  if (insertResult.error) {
    throw new Error(
      "Campaign insertion failed: " +
      insertResult.error.message,
    );
  }

  const insertedCount = insertResult.data?.length ?? 0;

  // Second: refresh ONLY the observation timestamp.
  // Do not update updated_at or any manually enriched fields.
  const refreshResult = await admin
    .from("airdrop_campaigns")
    .update({
      last_seen_at: checkedAt,
    })
    .eq("source_id", source.id)
    .in("external_campaign_id", externalIds)
    .select("id");

  if (refreshResult.error) {
    throw new Error(
      "Campaign last-seen refresh failed: " +
      refreshResult.error.message,
    );
  }

  const existingRefreshedCount = Math.max(
    0,
    rows.length - insertedCount,
  );

  return {
    inserted: insertedCount,

    existingRefreshed: existingRefreshedCount,

    seen: rows.length,
  };
}


// ============================================================
// MAIN EDGE FUNCTION
// ============================================================

export default {
  fetch: withSupabase(
    { auth: "secret" },
    async (request, ctx) => {

      // ------------------------------------------------------
      // METHOD CHECK
      // ------------------------------------------------------

      if (request.method !== "POST") {
        return Response.json(
          {
            ok: false,
            error: "POST required.",
          },
          { status: 405 },
        );
      }


      // ------------------------------------------------------
      // REQUEST BODY
      // ------------------------------------------------------

      let requestBody: any = {};

      try {
        requestBody = await request.json();
      } catch {
        return Response.json(
          {
            ok: false,
            error: "Request body must be valid JSON.",
          },
          { status: 400 },
        );
      }

      if (
        requestBody &&
        requestBody.action &&
        requestBody.action !== "scan"
      ) {
        return Response.json(
          {
            ok: false,
            error: "Only action=scan is supported.",
          },
          { status: 400 },
        );
      }


      // ------------------------------------------------------
      // ADMIN CLIENT
      // ------------------------------------------------------

      try {
        const admin = ctx.supabaseAdmin;

        if (!admin) {
          throw new Error(
            "Admin database client unavailable. Invoke using the Supabase Secret API key.",
          );
        }


        // ----------------------------------------------------
        // LOAD ENABLED FEED SOURCES
        // ----------------------------------------------------

        const sourceQuery = await admin
          .from("airdrop_sources")
          .select(
            "id,source_code,display_name,feed_url,enabled",
          )
          .eq("enabled", true)
          .not("feed_url", "is", null)
          .limit(MAX_SOURCES);

        if (sourceQuery.error) {
          throw new Error(
            "Could not load feed sources: " +
            sourceQuery.error.message,
          );
        }

        const sources = (sourceQuery.data || []) as FeedSource[];


        // ----------------------------------------------------
        // GLOBAL COUNTERS
        // ----------------------------------------------------

        let totalFound = 0;

        let totalInserted = 0;

        let totalExistingRefreshed = 0;

        let totalSeen = 0;

        let totalFailed = 0;

        const sourceResults: any[] = [];

        // Avoid duplicate items within this invocation.
        const seen = new Set<string>();


        // ----------------------------------------------------
        // PROCESS SOURCES
        //
        // Sources remain sequential to control resource use.
        // ----------------------------------------------------

        for (const source of sources) {

          if (totalSeen >= MAX_TOTAL_ITEMS) {
            break;
          }

          const checkedAt = new Date().toISOString();

          try {

            // Validate configured URL.
            const feedUrl = safeHttpsUrl(
              String(source.feed_url || ""),
            );

            if (
              !feedUrl ||
              !isAllowedFeedHost(feedUrl)
            ) {
              throw new Error(
                "Invalid or unsupported feed URL.",
              );
            }


            // Fetch public RSS/Atom.
            const xml = await readFeed(feedUrl);


            // Parse items.
            const parsedItems = parseFeedItems(xml);


            // Keep only relevant opportunity leads.
            const relevantItems = parsedItems.filter(
              (item) =>
                matchesOpportunity(
                  item.title + " " + item.description,
                ),
            );

            totalFound += relevantItems.length;


            // ------------------------------------------------
            // BUILD CANDIDATE ROWS
            // ------------------------------------------------

            const rows: Record<string, unknown>[] = [];

            for (const item of relevantItems) {

              if (
                totalSeen + rows.length >= MAX_TOTAL_ITEMS
              ) {
                break;
              }

              const link = safeHttpsUrl(item.link);

              if (!link) continue;

              const externalId = link
                .replace(/#.*$/, "")
                .slice(0, 1800);

              const dedupeKey =
                String(source.id) + ":" + externalId;

              if (seen.has(dedupeKey)) {
                continue;
              }

              seen.add(dedupeKey);

              rows.push(
                buildCampaignRow(
                  source,
                  item,
                  link,
                  checkedAt,
                ),
              );
            }


            // ------------------------------------------------
            // SAVE CAMPAIGNS SAFELY
            // ------------------------------------------------

            const saved = await saveCampaignRows(
              admin,
              source,
              rows,
              checkedAt,
            );

            totalInserted += saved.inserted;

            totalExistingRefreshed +=
              saved.existingRefreshed;

            totalSeen += saved.seen;


            // ------------------------------------------------
            // UPDATE SOURCE HEALTH
            // ------------------------------------------------

            const healthUpdate = await admin
              .from("airdrop_sources")
              .update({
                last_checked_at: checkedAt,
                health_status: "healthy",
                updated_at: checkedAt,
              })
              .eq("id", source.id);

            if (healthUpdate.error) {
              throw new Error(
                "Source health update failed: " +
                healthUpdate.error.message,
              );
            }


            // ------------------------------------------------
            // SAVE DISCOVERY RUN
            // ------------------------------------------------

            const runInsert = await admin
              .from("airdrop_discovery_runs")
              .insert({
                source_id: source.id,

                source_code: source.source_code,

                run_status: "healthy",

                items_found: relevantItems.length,

                // Only truly inserted rows are counted here.
                items_saved: saved.inserted,

                checked_at: checkedAt,

                details: {
                  feed_items_read: parsedItems.length,

                  relevant_items: relevantItems.length,

                  items_seen: saved.seen,

                  items_inserted: saved.inserted,

                  existing_items_refreshed:
                    saved.existingRefreshed,

                  preservation_policy:
                    "Existing campaign enrichment is never overwritten by RSS rediscovery.",
                },
              });

            if (runInsert.error) {
              throw new Error(
                "Discovery run logging failed: " +
                runInsert.error.message,
              );
            }


            // ------------------------------------------------
            // SOURCE RESULT
            // ------------------------------------------------

            sourceResults.push({
              source: source.source_code,

              status: "healthy",

              items_read: parsedItems.length,

              items_found: relevantItems.length,

              items_seen: saved.seen,

              items_inserted: saved.inserted,

              existing_items_refreshed:
                saved.existingRefreshed,
            });

          } catch (sourceError) {

            totalFailed += 1;

            const message = errorText(
              sourceError,
            ).slice(0, 1000);


            // Mark failed source.
            const healthFailure = await admin
              .from("airdrop_sources")
              .update({
                last_checked_at: checkedAt,
                health_status: "degraded",
                updated_at: checkedAt,
              })
              .eq("id", source.id);

            if (healthFailure.error) {
              console.error(
                "Could not update failed source health:",
                healthFailure.error.message,
              );
            }


            // Record failed discovery run.
            const failureLog = await admin
              .from("airdrop_discovery_runs")
              .insert({
                source_id: source.id,

                source_code: source.source_code,

                run_status: "failed",

                items_found: 0,

                items_saved: 0,

                error_message: message,

                checked_at: checkedAt,

                details: {
                  feed_items_read: 0,

                  preservation_policy:
                    "No existing enriched campaign fields were intentionally modified.",
                },
              });

            if (failureLog.error) {
              console.error(
                "Could not save discovery failure:",
                failureLog.error.message,
              );
            }


            sourceResults.push({
              source: source.source_code,

              status: "failed",

              error: message,
            });
          }
        }


        // ----------------------------------------------------
        // FINAL RESPONSE
        // ----------------------------------------------------

        return Response.json({

          ok: true,

          collector: "NEXUS Airdrop Discovery V1.2",

          checked_at: new Date().toISOString(),

          sources_checked: sourceResults.length,

          items_found: totalFound,

          items_seen: totalSeen,

          items_inserted: totalInserted,

          existing_items_refreshed:
            totalExistingRefreshed,

          // Backward-compatible total.
          items_saved_or_updated:
            totalInserted + totalExistingRefreshed,

          sources_failed: totalFailed,

          verification_policy:
            "All RSS-derived records remain unverified discovery leads. Existing verified campaign records are preserved.",

          existing_record_policy:
            "Conflicting campaign records are never overwritten. Only last_seen_at is refreshed.",

          source_results: sourceResults,

        });

      } catch (error) {

        const message = errorText(error);

        console.error(
          "NEXUS airdrop discovery failed:",
          message,
        );

        return Response.json(
          {
            ok: false,
            error: message,
          },
          { status: 500 },
        );
      }
    },
  ),
};
