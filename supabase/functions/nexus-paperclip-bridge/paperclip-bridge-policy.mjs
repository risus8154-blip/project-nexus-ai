const PRIVATE_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export function normalizePaperclipBaseUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    if (PRIVATE_HOSTS.has(url.hostname.toLowerCase()) || url.hostname.endsWith(".local")) return null;
    if (/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname)) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function sanitizePaperclipAgent(agent) {
  if (!agent || typeof agent !== "object" || Array.isArray(agent)) return null;
  const pick = (key, max = 120) => typeof agent[key] === "string" ? agent[key].slice(0, max) : null;
  return {
    id: pick("id", 80),
    name: pick("name", 120) || pick("displayName", 120) || "Unnamed agent",
    role: pick("role", 80),
    status: pick("status", 40),
    adapterType: pick("adapterType", 80),
  };
}

export function sanitizePaperclipIssue(issue) {
  if (!issue || typeof issue !== "object" || Array.isArray(issue)) return null;
  const pick = (key, max = 180) => typeof issue[key] === "string" ? issue[key].slice(0, max) : null;
  return {
    id: pick("id", 80),
    identifier: pick("identifier", 40),
    title: pick("title", 180),
    status: pick("status", 40),
    priority: typeof issue.priority === "number" && Number.isFinite(issue.priority) ? issue.priority : null,
    assigneeAgentId: pick("assigneeAgentId", 80),
  };
}

export function extractPaperclipList(payload, key) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray(payload[key])) return payload[key];
  return [];
}
