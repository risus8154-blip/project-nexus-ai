export function isApprovedOfficialSourceUrl(
  value: unknown,
  officialDomain: string,
  additionalDomains: string[] = [],
  additionalPathRules: string[] = [],
): value is string {
  if (typeof value !== "string" || !value || typeof officialDomain !== "string" || !officialDomain) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const domains = [officialDomain, ...additionalDomains]
      .filter((domain): domain is string => typeof domain === "string")
      .map(domain => domain.toLowerCase())
      .filter(domain => /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(domain) && !domain.includes(".."));
    const domainAllowed = domains.some(domain => host === domain || host.endsWith("." + domain));
    const pathAllowed = additionalPathRules.some(rule => {
      const separator = rule.indexOf("/");
      if (separator <= 0) return false;
      const allowedHost = rule.slice(0, separator).toLowerCase();
      const rawAllowedPath = rule.slice(separator);
      const allowedPath = rawAllowedPath.endsWith("/") ? rawAllowedPath.slice(0, -1) : rawAllowedPath;
      return host === allowedHost &&
        (url.pathname === allowedPath || url.pathname.startsWith(allowedPath + "/"));
    });
    return url.protocol === "https:" && !url.username && !url.password && !url.hash &&
      (domainAllowed || pathAllowed);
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


export function isSupportedOfficialSourceContentType(
  contentType: string,
  kind: "official_terms" | "official_docs" | "official_agent_skill" | "official_api" | "official_rewards",
  pathname: string,
): boolean {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (/^text\/(?:html|plain|markdown|x-markdown|xml|yaml|x-yaml)$/.test(type)) return true;
  if (/^application\/(?:json|xml|markdown|yaml|x-yaml|[^;]+\+json)$/.test(type)) return true;
  // Some publisher OpenAPI hosts label a public .yaml/.yml/.json document as
  // octet-stream. Accept that only for explicitly allowlisted API document URLs;
  // all other binary formats remain rejected.
  return kind === "official_api" &&
    /\.(?:yaml|yml|json)$/i.test(String(pathname || "")) &&
    type === "application/octet-stream";
}

export function isLikelyTextDocument(raw: string): boolean {
  return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(String(raw || ""));
}
