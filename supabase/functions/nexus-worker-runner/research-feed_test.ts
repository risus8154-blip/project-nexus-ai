import {
  OFFICIAL_RESEARCH_FEEDS,
  parseOfficialResearchFeed,
} from "./research-feed.ts";

Deno.test("official research feeds are fixed HTTPS URLs on exact allowlisted hosts", () => {
  if (OFFICIAL_RESEARCH_FEEDS.length !== 3) throw new Error("Expected exactly three feeds.");
  for (const feed of OFFICIAL_RESEARCH_FEEDS) {
    const url = new URL(feed.url);
    if (url.protocol !== "https:") throw new Error("Feed URL must use HTTPS.");
    if (!feed.allowedHosts.includes(url.hostname)) throw new Error("Feed host is not allowlisted.");
  }
});

Deno.test("RSS parser returns dated official items and preserves source links", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS.find(item => item.id === "sec-press-releases")!;
  const xml = `<?xml version="1.0"?>
    <rss><channel><item>
      <title>SEC: Crypto asset policy update</title>
      <link>https://www.sec.gov/news/press-release/example</link>
      <description><![CDATA[An official update about &amp; digital assets.]]></description>
      <pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate>
    </item></channel></rss>`;
  const rows = parseOfficialResearchFeed(xml, feed);
  if (rows.length !== 1) throw new Error("Expected one RSS item.");
  if (rows[0].title !== "SEC: Crypto asset policy update") throw new Error("RSS title mismatch.");
  if (rows[0].url !== "https://www.sec.gov/news/press-release/example") throw new Error("RSS link mismatch.");
  if (!rows[0].snippet.includes("digital assets")) throw new Error("RSS description was not decoded.");
  if (rows[0].published_at !== "2026-12-03T10:00:00.000Z") throw new Error("RSS date mismatch.");
});

Deno.test("Atom parser reads link href and rejects links outside the feed host", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS.find(item => item.id === "ethereum-foundation")!;
  const xml = `<feed>
    <entry>
      <title>Protocol research update</title>
      <link href="https://blog.ethereum.org/en/post/example" />
      <summary>Protocol development news.</summary>
      <updated>2026-12-02T12:00:00Z</updated>
    </entry>
    <entry>
      <title>Untrusted external redirect</title>
      <link href="https://malicious.example/steal" />
      <summary>Should be rejected.</summary>
    </entry>
  </feed>`;
  const rows = parseOfficialResearchFeed(xml, feed);
  if (rows.length !== 1) throw new Error("Expected only the allowlisted Atom item.");
  if (rows[0].url !== "https://blog.ethereum.org/en/post/example") throw new Error("Atom link mismatch.");
});

Deno.test("RSS parser ignores credentialed, non-HTTPS and unapproved links", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS.find(item => item.id === "federal-reserve-press-releases")!;
  const xml = `<rss><channel>
    <item><title>HTTP item</title><link>http://www.federalreserve.gov/a</link></item>
    <item><title>Wrong host</title><link>https://evil.example/b</link></item>
    <item><title>Credential URL</title><link>https://user:pass@www.federalreserve.gov/c</link></item>
  </channel></rss>`;
  if (parseOfficialResearchFeed(xml, feed).length !== 0) throw new Error("Unapproved links must be rejected.");
});

Deno.test("RSS parser handles empty and malformed feed content safely", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS[0];
  if (parseOfficialResearchFeed("", feed).length !== 0) throw new Error("Empty feed should return no items.");
  if (parseOfficialResearchFeed("<rss><channel>no entries</channel></rss>", feed).length !== 0) throw new Error("Feed without entries should return no items.");
});
