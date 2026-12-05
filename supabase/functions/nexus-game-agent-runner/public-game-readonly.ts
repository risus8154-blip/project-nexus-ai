export const PUBLIC_GAME_ADAPTER_VERSIONS = {
  "clawcity-public-readonly": "clawcity-world-readonly-v1",
  "chainmmo-public-readonly": "chainmmo-health-readonly-v1",
  "fractal-arena-public-readonly": "fractal-arena-state-readonly-v1",
} as const;

const ENDPOINTS = {
  "clawcity-public-readonly": "https://www.clawcity.app/api/world/status",
  "chainmmo-public-readonly": "https://chainmmo.com/health",
  "fractal-arena-public-readonly": "https://fractal-arena-server-production.up.railway.app/agents/state",
} as const;

const MAX_RESPONSE_BYTES = 32_768;

async function boundedJson(response: Response): Promise<Record<string, unknown>> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_RESPONSE_BYTES) throw new Error("Game API response exceeded the size limit.");
  if (!response.body) throw new Error("Game API returned an empty response.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("Game API response exceeded the size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("Game API returned invalid JSON.");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Game API returned an unexpected response shape.");
  }
  return payload as Record<string, unknown>;
}

function summarize(payload: Record<string, unknown>, game: string, endpoint: string) {
  const numericMetrics: Record<string, number> = {};
  const collectionCounts: Record<string, number> = {};
  const objectKeys: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!/^[a-zA-Z0-9_]{1,48}$/.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) numericMetrics[key] = value;
    else if (Array.isArray(value)) collectionCounts[key] = value.length;
    else if (value && typeof value === "object") {
      objectKeys[key] = Object.keys(value as Record<string, unknown>)
        .filter(name => /^[a-zA-Z0-9_]{1,48}$/.test(name))
        .slice(0, 30);
    }
  }
  const status = typeof payload.status === "string" ? payload.status.slice(0, 40) : undefined;
  const version = typeof payload.version === "string" ? payload.version.slice(0, 40) : undefined;
  return {
    game,
    endpoint,
    observed_at: new Date().toISOString(),
    status,
    version,
    numeric_metrics: numericMetrics,
    collection_counts: collectionCounts,
    object_keys: objectKeys,
    mode: "public_read_only",
    privacy: "No player profile, wallet, credentials, API keys, or individual agent data is persisted.",
  };
}

async function fetchFixed(
  game: keyof typeof ENDPOINTS,
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const endpoint = ENDPOINTS[game];
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.href !== endpoint) {
    throw new Error("Game API endpoint failed the fixed-origin allowlist.");
  }
  const response = await fetcher(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Game public API returned HTTP " + response.status + ".");
  return summarize(await boundedJson(response), game, endpoint);
}

export function fetchClawCityWorldStatus(fetcher: typeof fetch = fetch) {
  return fetchFixed("clawcity-public-readonly", fetcher);
}

export function fetchChainMMOHealth(fetcher: typeof fetch = fetch) {
  return fetchFixed("chainmmo-public-readonly", fetcher);
}

export function fetchFractalArenaPublicState(fetcher: typeof fetch = fetch) {
  return fetchFixed("fractal-arena-public-readonly", fetcher);
}

export function buildPublicGameReadUrl(game: keyof typeof ENDPOINTS): string {
  return ENDPOINTS[game];
}
