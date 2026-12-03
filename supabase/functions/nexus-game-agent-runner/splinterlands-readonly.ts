export const SPLINTERLANDS_ADAPTER_VERSION = "splinterlands-balances-readonly-v1";
export const SPLINTERLANDS_API_ORIGIN = "https://api.splinterlands.com";

export function normalizeSplinterlandsUsername(value: unknown): string {
  if (typeof value !== "string") throw new Error("Splinterlands username is required.");
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9.-]{2,15}$/.test(username)) {
    throw new Error("Splinterlands username format is invalid.");
  }
  return username;
}

export function buildSplinterlandsBalancesUrl(username: unknown): string {
  const safeUsername = normalizeSplinterlandsUsername(username);
  const url = new URL("/players/balances", SPLINTERLANDS_API_ORIGIN);
  url.searchParams.set("username", safeUsername);
  if (url.origin !== SPLINTERLANDS_API_ORIGIN || url.pathname !== "/players/balances") {
    throw new Error("Splinterlands endpoint failed the fixed-origin check.");
  }
  return url.toString();
}

async function readBoundedText(response: Response, maxBytes = 16_384): Promise<string> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("Splinterlands response exceeded the size limit.");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Splinterlands response exceeded the size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export async function fetchSplinterlandsBalances(
  username: unknown,
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const url = buildSplinterlandsBalancesUrl(username);
  const response = await fetcher(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error("Splinterlands public API returned HTTP " + response.status + ".");
  const raw = await readBoundedText(response);
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error("Splinterlands public API returned invalid JSON.");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Splinterlands public API returned an unexpected response shape.");
  }
  const record = payload as Record<string, unknown>;
  // Persist only a compact public balance snapshot. Never store battle data,
  // credentials, account keys, or transaction signing material.
  const balances: Record<string, number | string | boolean | null> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) balances[key] = value;
    else if (typeof value === "string") balances[key] = value.slice(0, 80);
    else if (typeof value === "boolean" || value === null) balances[key] = value;
  }
  return {
    adapter: SPLINTERLANDS_ADAPTER_VERSION,
    username: normalizeSplinterlandsUsername(username),
    observed_at: new Date().toISOString(),
    balances,
    mode: "public_read_only",
  };
}
