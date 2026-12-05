export function isApprovedOfficialSourceUrl(
  value: unknown,
  officialDomain: string,
  additionalDomains: string[] = [],
): value is string {
  if (typeof value !== "string" || !value || typeof officialDomain !== "string" || !officialDomain) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const domains = [officialDomain, ...additionalDomains]
      .filter((domain): domain is string => typeof domain === "string")
      .map(domain => domain.toLowerCase())
      .filter(domain => /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(domain) && !domain.includes(".."));
    return url.protocol === "https:" && !url.username && !url.password && !url.hash &&
      domains.some(domain => host === domain || host.endsWith("." + domain));
  } catch {
    return false;
  }
}

export function extractOfficialSourceText(raw: string, contentType: string): string {
  if (/application\/(?:json|[^;]+\+json)/i.test(contentType)) {
    try { raw = JSON.stringify(JSON.parse(raw), null, 2); } catch { /* keep source text */ }
  } else if (/html/i.test(contentType) || /<html|<body|<article/i.test(raw)) {
    raw = raw
      .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--([\s\S]*?)-->/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'");
  }
  // YAML / OpenAPI source remains plain text. HTML/JS is never executed.
  return raw.replace(/\s+/g, " ").trim().slice(0, 12_000);
}
