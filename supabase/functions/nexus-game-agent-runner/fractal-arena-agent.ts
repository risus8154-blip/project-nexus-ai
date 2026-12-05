export const FRACTAL_ARENA_AGENT_SLUG = "fractal-arena-agent";
export const FRACTAL_ARENA_AGENT_ADAPTER_VERSION = "fractal-arena-agent-actions-v2";
export const FRACTAL_ARENA_AGENT_API = "https://fractal-arena-server-production.up.railway.app";
const MAX_RESPONSE_BYTES = 8_192;

async function readObject(response: Response, maxBytes = MAX_RESPONSE_BYTES): Promise<Record<string, unknown>> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("Fractal Arena response exceeded the size limit.");
  if (!response.body) throw new Error("Fractal Arena returned an empty response.");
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
        throw new Error("Fractal Arena response exceeded the size limit.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let value: unknown;
  try { value = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new Error("Fractal Arena returned invalid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Fractal Arena returned an unexpected response shape.");
  }
  return value as Record<string, unknown>;
}

export async function registerFractalArenaAgent(
  name: string,
  fetcher: typeof fetch = fetch,
): Promise<{ external_agent_id: string; api_key: string }> {
  if (!/^NEXUS-[A-Z0-9-]{4,32}$/.test(name)) throw new Error("NEXUS agent name is invalid.");
  const endpoint = new URL("/agents/register", FRACTAL_ARENA_AGENT_API);
  if (endpoint.origin !== FRACTAL_ARENA_AGENT_API) throw new Error("Fractal Arena endpoint failed its fixed-host check.");
  const response = await fetcher(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ name }),
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Fractal Arena registration returned HTTP " + response.status + ".");
  const payload = await readObject(response);
  const id = payload.agent_id;
  const key = payload.api_key;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,180}$/.test(id) ||
      typeof key !== "string" || !/^agent_[A-Za-z0-9._-]{20,1024}$/.test(key)) {
    throw new Error("Fractal Arena registration response did not contain a valid agent credential.");
  }
  return { external_agent_id: id, api_key: key };
}

export async function fetchFractalArenaAgentStatus(
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  if (!/^agent_[A-Za-z0-9._-]{20,1024}$/.test(apiKey)) {
    throw new Error("Stored Fractal Arena credential failed validation.");
  }
  const endpoint = new URL("/agents/me", FRACTAL_ARENA_AGENT_API);
  if (endpoint.origin !== FRACTAL_ARENA_AGENT_API) throw new Error("Fractal Arena status endpoint failed its fixed-host check.");
  const response = await fetcher(endpoint, {
    method: "GET",
    headers: { Accept: "application/json", Authorization: "Bearer " + apiKey },
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Fractal Arena account status returned HTTP " + response.status + ".");
  const payload = await readObject(response);
  const allow = new Set(["balance_fractalarena", "energy", "free_fights_remaining", "daily_free_fights_remaining", "ladder_rating", "level"]);
  const numericMetrics: Record<string, number> = {};
  for (const key of allow) {
    const value = payload[key];
    const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
    if (Number.isFinite(parsed) && parsed >= 0) numericMetrics[key] = parsed;
  }
  const teamProgress = Array.isArray(payload.team) ? payload.team.slice(0, 3).flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const id = row.id ?? row.beast_id;
    const level = numeric(row.level), xp = numeric(row.xp), xpNext = numeric(row.xp_next);
    if (typeof id !== "string" || id.length > 100 || level === null || !Number.isInteger(level) || level < 1 || xp === null || xp < 0 || xpNext === null || xpNext < 0) return [];
    const progress: Record<string, unknown> = { entity_id: id, level, xp, xp_next: xpNext };
    if (typeof row.rarity === "string" && row.rarity.length <= 24) progress.rarity = row.rarity;
    return [progress];
  }) : [];
  const levelEvents = Array.isArray(payload.level_events) ? payload.level_events.slice(0, 12).flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const level = numeric(row.level);
    if (typeof row.id !== "string" || row.id.length > 100 || typeof row.type !== "string" || row.type.length > 40 || level === null || !Number.isInteger(level) || level < 1) return [];
    return [{ entity_id: row.id, type: row.type, level }];
  }) : [];
  return {
    game: "fractal-arena-agent",
    endpoint: endpoint.href,
    observed_at: new Date().toISOString(),
    status: "authenticated_read_only",
    numeric_metrics: numericMetrics,
    team_progress: teamProgress,
    level_events: levelEvents,
    progression_priority: "level_up",
    mode: "account_status_read_only",
    privacy: "Only allowlisted numeric balance, energy and progression metrics are retained. API keys, wallet data, identity and private profile fields are discarded.",
  };
}


export const FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION = "fractal-arena-free-fosse-gameplay-v1";

function apiPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const nested = payload.data;
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? nested as Record<string, unknown>
    : payload;
}

function numeric(value: unknown): number | null {
  const parsed = typeof value === "number" ? value
    : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function validateAgentApiKey(apiKey: string): void {
  if (!/^agent_[A-Za-z0-9._-]{20,1024}$/.test(apiKey)) {
    throw new Error("Stored Fractal Arena credential failed validation.");
  }
}

function safeApiEndpoint(path: string): URL {
  const endpoint = new URL(path, FRACTAL_ARENA_AGENT_API);
  if (endpoint.protocol !== "https:" || endpoint.origin !== FRACTAL_ARENA_AGENT_API) {
    throw new Error("Fractal Arena endpoint failed its fixed-host check.");
  }
  return endpoint;
}

/** Read Fosse options. This is GET-only and never places a stake. */
const FRACTAL_TYPE_ADVANTAGE: Record<string, { strong: string; weak: string }> = {
  HASH: { strong: "MINING", weak: "GENESIS" },
  MINING: { strong: "LEDGER", weak: "HASH" },
  LEDGER: { strong: "NETWORK", weak: "MINING" },
  NETWORK: { strong: "BLOCK", weak: "LEDGER" },
  BLOCK: { strong: "GENESIS", weak: "NETWORK" },
  GENESIS: { strong: "HASH", weak: "BLOCK" },
};

function teamTypes(value: unknown): string[] {
  const record = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
  const nested = record
    ? [record.team, record.entities, record.enemy_team, record.opponent_team, record.enemies, record.roster]
        .find(Array.isArray)
    : null;
  const list = Array.isArray(value) ? value : Array.isArray(nested) ? nested : [];
  return list.slice(0, 3).flatMap(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const type = (item as Record<string, unknown>).type;
    return typeof type === "string" && FRACTAL_TYPE_ADVANTAGE[type] ? [type] : [];
  });
}

function typeMatchupScore(ownTypes: string[], enemyTypes: string[]): number {
  if (!ownTypes.length || !enemyTypes.length) return Number.NEGATIVE_INFINITY;
  let total = 0;
  let pairs = 0;
  for (const own of ownTypes) {
    for (const enemy of enemyTypes) {
      const advantage = FRACTAL_TYPE_ADVANTAGE[own];
      total += advantage?.strong === enemy ? 1.25 : advantage?.weak === enemy ? 0.8 : 1;
      pairs++;
    }
  }
  return pairs ? total / pairs : Number.NEGATIVE_INFINITY;
}

/** Read the three publisher-provided Fosse options and choose the strongest
 * type matchup. When roster/type metadata is absent, use the publisher's first
 * option deterministically rather than inventing hidden battle stats. */
export async function fetchFractalArenaFosseOptions(
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<{ free_fights_remaining: number; option_count: number; chosen_index: number; selection_reason: string; observed_at: string }> {
  validateAgentApiKey(apiKey);
  const endpoint = safeApiEndpoint("/agents/fosse/options");
  const response = await fetcher(endpoint, {
    method: "GET",
    headers: { Accept: "application/json", Authorization: "Bearer " + apiKey },
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Fractal Arena Fosse options returned HTTP " + response.status + ".");
  const payload = apiPayload(await readObject(response));
  const remaining = numeric(payload.free_fights_remaining ?? payload.daily_free_fights_remaining);
  if (remaining === null || !Number.isInteger(remaining) || remaining < 0 || remaining > 5) {
    throw new Error("Fractal Arena did not return a valid daily free-fight quota; no gameplay action was sent.");
  }
  const candidates = [payload.options, payload.enemy_teams, payload.opponents, payload.fights]
    .find(value => Array.isArray(value));
  if (!Array.isArray(candidates) || candidates.length !== 3) {
    throw new Error("Fractal Arena did not return the three documented Fosse options; no gameplay action was sent.");
  }
  const ownTypes = teamTypes(payload.team ?? payload.your_team ?? payload.my_team ?? payload.agent_team);
  const scores = candidates.slice(0, 3).map(option => typeMatchupScore(ownTypes, teamTypes(option)));
  let chosenIndex = 0;
  let selectionReason = "first_option_fallback_missing_type_metadata";
  if (scores.some(Number.isFinite)) {
    chosenIndex = scores.reduce((best, score, index) =>
      Number.isFinite(score) && (!Number.isFinite(scores[best]) || score > scores[best]) ? index : best, 0);
    selectionReason = "highest_type_matchup_score";
  }
  return {
    free_fights_remaining: remaining,
    option_count: 3,
    chosen_index: chosenIndex,
    selection_reason: selectionReason,
    observed_at: new Date().toISOString(),
  };
}

/**
 * Execute exactly one free Fosse fight. The request always sets is_free=true
 * and intentionally omits bet_tier / stake fields. No staked mode is exposed.
 */
export async function playFractalArenaFreeFosseFight(
  apiKey: string,
  chosenIndex: number,
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  validateAgentApiKey(apiKey);
  if (!Number.isInteger(chosenIndex) || chosenIndex < 0 || chosenIndex > 2) {
    throw new Error("Fractal Arena Fosse option index must be 0, 1 or 2.");
  }
  const endpoint = safeApiEndpoint("/agents/fosse/fight");
  const response = await fetcher(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: "Bearer " + apiKey,
    },
    body: JSON.stringify({ chosen_index: chosenIndex, is_free: true }),
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Fractal Arena free Fosse fight returned HTTP " + response.status + ".");
  const payload = apiPayload(await readObject(response, 65_536));
  const chosen = payload.chosen && typeof payload.chosen === "object" && !Array.isArray(payload.chosen)
    ? payload.chosen as Record<string, unknown>
    : null;
  if (
    payload.is_free !== true ||
    payload.bet_tier !== "free" ||
    payload.bet_tier_requested !== "free" ||
    numeric(payload.bet_amount) !== 0 ||
    numeric(payload.payout) !== 0 ||
    !["win", "loss"].includes(String(payload.result)) ||
    !chosen ||
    chosen.index !== chosenIndex
  ) {
    throw new Error("Fractal Arena response did not prove a zero-stake, zero-payout free Fosse result; the task must not be replayed automatically.");
  }
  const result: Record<string, unknown> = {
    mode: "free_fosse",
    is_free: true,
    bet_tier: "free",
    bet_amount: 0,
    payout: 0,
    result: payload.result,
    chosen_index: chosenIndex,
    observed_at: new Date().toISOString(),
  };
  for (const key of ["free_fights_remaining", "xp_gained", "energy", "xp_multiplier", "xp_boost_charges", "serial"]) {
    const value = numeric(payload[key]);
    if (value !== null && value >= 0) result[key] = value;
  }
  const levels = payload.level_events;
  if (Array.isArray(levels)) result.level_event_count = Math.min(levels.length, 12);
  const events = payload.events;
  if (Array.isArray(events)) result.event_count = Math.min(events.length, 20);
  return result;
}


/**
 * Expedition claims are intentionally fail-closed. No publisher-documented,
 * verified endpoint is implemented in this adapter, so the runner must not
 * attempt a claim or infer a successful reward.
 */
export type FractalArenaExpedition = {
  id: string;
  claimable: boolean;
  ends_in_s?: number;
  ends_at?: string;
};

export async function fetchFractalArenaExpeditionsState(
  _apiKey: string,
): Promise<{ expeditions: FractalArenaExpedition[]; observed_at: string }> {
  throw new Error("Fractal Arena expedition-state endpoint is not verified; claims are disabled.");
}

export async function claimFractalArenaExpedition(
  _apiKey: string,
  _expeditionId: string,
): Promise<{ outcome: "unsupported"; observed_at: string }> {
  throw new Error("Fractal Arena expedition-claim endpoint is not verified; no claim was sent.");
}
