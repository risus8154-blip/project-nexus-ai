import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";

const MODEL = "gemini-embedding-001";
const DIMENSIONS = 768;
const SAFE_MEMORY_TYPES = new Set([
  "project_decision", "workflow_constraint",
  "technical_setup", "project_status", "tool_preference",
]);
const SENSITIVE = /\b(health|medical|diagnos(?:is|ed)|symptom|medication|blood pressure|blood sugar|diabet(?:es|ic)|weight|diet|calorie|workout|gym|pregnan(?:t|cy)|bank(?: account)?|account number|portfolio|balance|transaction|salary|income|tax|investment|wallet address|religion|religious|spiritual|politic(?:al|s)?|sexual|orientation|race|ethnic|union|criminal|password|secret|api[_ -]?key|private key|seed phrase|recovery phrase|access token|bearer)\b/i;

function response(body: unknown, status = 200) {
  return Response.json(body, { status });
}
async function digest(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((v) => v.toString(16).padStart(2, "0")).join("");
}
function safeText(content: Record<string, unknown>) {
  const summary = typeof content.summary === "string" ? content.summary.trim().slice(0, 1600) : "";
  const tags = Array.isArray(content.tags)
    ? content.tags.filter((v): v is string => typeof v === "string").slice(0, 8).map(v => v.slice(0, 40))
    : [];
  const text = [summary, ...tags].filter(Boolean).join("\n");
  if (!summary || SENSITIVE.test(text)) return "";
  return text;
}
async function embed(text: string, taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") {
  const apiKey = Deno.env.get("NEXUS_GEMINI_EMBEDDING_API_KEY");
  const freeTierConfirmed = Deno.env.get("NEXUS_GEMINI_EMBEDDING_FREE_TIER_CONFIRMED") === "true";
  if (!apiKey || !freeTierConfirmed) throw new Error("GEMINI_EMBEDDING_FREE_TIER_NOT_CONFIGURED");
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":embedContent", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      model: "models/" + MODEL,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: DIMENSIONS,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error("Gemini embedding request failed (HTTP " + res.status + ").");
  const data = await res.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length !== DIMENSIONS || values.some((v: unknown) => typeof v !== "number" || !Number.isFinite(v))) {
    throw new Error("Gemini returned an invalid embedding vector.");
  }
  return values as number[];
}

export default {
  fetch: withSupabase({ auth: ["user"] }, async (req, ctx) => {
    if (req.method !== "POST") return response({ error: "POST method required" }, 405);
    try {
      if (ctx.authMode !== "user") return response({ error: "Sign-in required" }, 401);
      const { data: auth, error: authError } = await ctx.supabase.auth.getUser();
      const user = auth?.user;
      if (authError || !user?.id) return response({ error: "User authentication failed" }, 401);
      const body = await req.json().catch(() => ({}));
      const action = typeof body?.action === "string" ? body.action : "search";
      const db = ctx.supabase;

      if (action === "index_my_memories") {
        const { data: memories, error } = await db.from("nexus_agent_memory")
          .select("id,user_id,memory_type,content,updated_at")
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(100);
        if (error) throw error;
        const allMemories = memories || [];
        const selectedMemories = typeof body?.memory_id === "string" && /^[0-9a-f-]{36}$/i.test(body.memory_id)
          ? allMemories.filter((row: any) => row.id === body.memory_id)
          : allMemories;
        let indexed = 0, skipped = 0;
        for (const memory of selectedMemories) {
          if (!SAFE_MEMORY_TYPES.has(String(memory.memory_type))) { skipped++; continue; }
          const text = safeText(memory.content || {});
          if (!text) { skipped++; continue; }
          const contentHash = await digest(memory.memory_type + "\n" + text);
          const { data: existing } = await db.from("nexus_agent_memory_embeddings")
            .select("content_hash").eq("memory_id", memory.id).maybeSingle();
          if (existing?.content_hash === contentHash) continue;
          const embedding = await embed(text, "RETRIEVAL_DOCUMENT");
          const { error: upsertError } = await db.from("nexus_agent_memory_embeddings").upsert({
            memory_id: memory.id, user_id: user.id, embedding: "[" + embedding.join(",") + "]",
            embedding_model: MODEL, content_hash: contentHash, updated_at: new Date().toISOString(),
          }, { onConflict: "memory_id" });
          if (upsertError) throw upsertError;
          indexed++;
        }
        return response({ success: true, indexed, skipped, scanned: selectedMemories.length, model: MODEL, dimensions: DIMENSIONS });
      }

      if (action !== "search") return response({ error: "Unsupported action" }, 400);
      const query = typeof body?.query === "string" ? body.query.trim().slice(0, 600) : "";
      if (!query) return response({ error: "A non-empty query is required" }, 400);
      if (SENSITIVE.test(query)) return response({ success: true, memories: [], skipped_sensitive_query: true });
      const limit = Math.max(1, Math.min(Number(body?.limit) || 8, 20));
      const vector = await embed(query, "RETRIEVAL_QUERY");
      const { data, error } = await db.rpc("nexus_search_agent_memory", {
        query_embedding: "[" + vector.join(",") + "]",
        match_count: limit,
      });
      if (error) throw error;
      return response({ success: true, retrieval: "gemini_pgvector", model: MODEL, dimensions: DIMENSIONS, memories: data || [] });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected error";
      if (message === "GEMINI_EMBEDDING_FREE_TIER_NOT_CONFIGURED") return response({ error: "A dedicated Gemini embedding key and explicit free-tier confirmation are required.", code: message }, 503);
      return response({ error: message.slice(0, 300) }, 500);
    }
  }),
};
