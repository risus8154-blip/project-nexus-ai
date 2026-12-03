export type OfficialResearchFeed = {
  id: string;
  label: string;
  url: string;
  allowedHosts: readonly string[];
};

export const OFFICIAL_RESEARCH_FEEDS: readonly OfficialResearchFeed[] = [
  {
    id: "ethereum-foundation",
    label: "Ethereum Foundation official blog",
    url: "https://blog.ethereum.org/en/feed.xml",
    allowedHosts: ["blog.ethereum.org"],
  },
  {
    id: "sec-press-releases",
    label: "U.S. SEC official press releases",
    url: "https://www.sec.gov/news/pressreleases.rss",
    allowedHosts: ["www.sec.gov"],
  },
  {
    id: "federal-reserve-press-releases",
    label: "Federal Reserve Board official press releases",
    url: "https://www.federalreserve.gov/feeds/press_all.xml",
    allowedHosts: ["www.federalreserve.gov"],
  },
];

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_match, code) => {
      const numeric = Number(code);
      return Number.isInteger(numeric) && numeric >= 0 && numeric <= 0x10ffff
        ? String.fromCodePoint(numeric)
        : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => {
      const numeric = Number.parseInt(code, 16);
      return Number.isInteger(numeric) && numeric >= 0 && numeric <= 0x10ffff
        ? String.fromCodePoint(numeric)
        : " ";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function firstXmlValue(block: string, names: string[]): string {
  for (const name of names) {
    const tag = new RegExp(
      `<(?:[a-z0-9_-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${name}\\s*>`,
      "i",
    ).exec(block);
    if (tag?.[1]) return decodeXml(tag[1]).slice(0, 1200);
  }
  return "";
}

function approvedFeedLink(raw: string, feed: OfficialResearchFeed): string | null {
  if (!raw) return null;

  try {
    const url = new URL(raw, feed.url);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!feed.allowedHosts.includes(url.hostname.toLowerCase())) return null;
    url.hash = "";
    return url.href.slice(0, 1800);
  } catch {
    return null;
  }
}

export function parseOfficialResearchFeed(
  xml: string,
  feed: OfficialResearchFeed,
  maxItems = 6,
) {
  if (typeof xml !== "string" || !xml.trim()) return [];

  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)]
    .slice(0, Math.max(1, Math.min(maxItems, 10)));

  const seen = new Set<string>();
  const results: Array<{
    title: string;
    url: string;
    snippet: string;
    published_at: string | null;
    provider: string;
  }> = [];

  for (const match of blocks) {
    const block = match[2];
    const title = firstXmlValue(block, ["title"]);
    let rawLink = firstXmlValue(block, ["link"]);

    if (!rawLink) {
      const atomLink = /<(?:[a-z0-9_-]+:)?link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?\s*>/i.exec(block);
      rawLink = atomLink?.[1] || "";
    }

    const url = approvedFeedLink(rawLink, feed);
    if (!title || !url || seen.has(url)) continue;

    const snippet = firstXmlValue(block, [
      "description",
      "summary",
      "content",
      "encoded",
    ]).slice(0, 700);

    const rawDate = firstXmlValue(block, [
      "pubDate",
      "published",
      "updated",
      "date",
    ]);
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedAt = parsedDate && Number.isFinite(parsedDate.getTime())
      ? parsedDate.toISOString()
      : null;

    seen.add(url);
    results.push({
      title: title.slice(0, 300),
      url,
      snippet,
      published_at: publishedAt,
      provider: feed.label + " (official RSS/Atom feed)",
    });
  }

  return results;
}

export async function fetchOfficialResearchFeeds() {
  const settled = await Promise.allSettled(
    OFFICIAL_RESEARCH_FEEDS.map(async feed => {
      const response = await fetch(feed.url, {
        headers: {
          "User-Agent": "NEXUS-AI-Worker/8.0 (+public research; contact: owner via project)",
          "Accept": "application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) throw new Error("HTTP " + response.status);

      const finalUrl = new URL(response.url || feed.url);
      if (!feed.allowedHosts.includes(finalUrl.hostname.toLowerCase()) || finalUrl.protocol !== "https:") {
        throw new Error("Feed redirected outside its approved host.");
      }

      const xml = await response.text();
      const results = parseOfficialResearchFeed(xml, feed, 6);
      if (!results.length) throw new Error("No parseable feed items were returned.");

      return results;
    }),
  );

  const results: ReturnType<typeof parseOfficialResearchFeed>[number][] = [];
  const warnings: string[] = [];

  settled.forEach((item, index) => {
    const feed = OFFICIAL_RESEARCH_FEEDS[index];
    if (item.status === "fulfilled") {
      results.push(...item.value);
    } else {
      warnings.push(
        feed.id + ": " + String(item.reason instanceof Error ? item.reason.message : item.reason).slice(0, 180),
      );
    }
  });

  return {
    results: results.slice(0, 18),
    warnings,
    feeds_configured: OFFICIAL_RESEARCH_FEEDS.length,
    feeds_successful: settled.filter(item => item.status === "fulfilled").length,
  };
}
