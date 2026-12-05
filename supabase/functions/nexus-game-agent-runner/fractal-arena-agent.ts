export const FRACTAL_ARENA_AGENT_SLUG = "fractal-arena-agent";
export const FRACTAL_ARENA_AGENT_ADAPTER_VERSION = "fractal-arena-agent-registration-v1";
export const FRACTAL_ARENA_AGENT_API = "https://fractalarena-server-production.up.railway.app";
const MAX_RESPONSE_BYTES = 8_192;

async function readObject(response: Response): Promise<Record<string, unknown>> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_RESPONSE_BYTES) throw new Error("Fractal Arena response exceeded the size limit.");
  if (!response.body) throw new Error("Fractal Arena returned an empty response.");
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
