import { assertEquals, assert, assertStringIncludes } from "jsr:@std/assert@1";
import {
  OFFICIAL_RESEARCH_FEEDS,
  parseOfficialResearchFeed,
} from "./research-feed.ts";

Deno.test("official research feeds are fixed HTTPS URLs on exact allowlisted hosts", () => {
  assertEquals(OFFICIAL_RESEARCH_FEEDS.length, 3);
  for (const feed of OFFICIAL_RESEARCH_FEEDS) {
    const url = new URL(feed.url);
    assertEquals(url.protocol, "https:");
    assert(feed.allowedHosts.includes(url.hostname));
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
  assertEquals(rows.length, 1);
  assertEquals(rows[0].title, "SEC: Crypto asset policy update");
  assertEquals(rows[0].url, "https://www.sec.gov/news/press-release/example");
  assertStringIncludes(rows[0].snippet, "digital assets");
  assertEquals(rows[0].published_at, "2026-12-03T10:00:00.000Z");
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
  assertEquals(rows.length, 1);
  assertEquals(rows[0].url, "https://blog.ethereum.org/en/post/example");
});

Deno.test("RSS parser ignores credentialed, non-HTTPS and unapproved links", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS.find(item => item.id === "federal-reserve-press-releases")!;
  const xml = `<rss><channel>
    <item><title>HTTP item</title><link>http://www.federalreserve.gov/a</link></item>
    <item><title>Wrong host</title><link>https://evil.example/b</link></item>
    <item><title>Credential URL</title><link>https://user:pass@www.federalreserve.gov/c</link></item>
  </channel></rss>`;
  assertEquals(parseOfficialResearchFeed(xml, feed).length, 0);
});

Deno.test("RSS parser handles empty and malformed feed content safely", () => {
  const feed = OFFICIAL_RESEARCH_FEEDS[0];
  assertEquals(parseOfficialResearchFeed("", feed), []);
  assertEquals(parseOfficialResearchFeed("<rss><channel>no entries</channel></rss>", feed), []);
});
