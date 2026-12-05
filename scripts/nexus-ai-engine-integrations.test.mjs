import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../supabase/functions/nexus-ai-engine/source/index.ts", import.meta.url), "utf8");
const rootSource = await readFile(new URL("../supabase/functions/nexus-ai-engine/index.ts", import.meta.url), "utf8");
test("root and deployed nested entrypoints stay synchronized", () => {
  assert.equal(rootSource.replaceAll('from "./_shared/', 'from "../_shared/'), source);
});
test("NEXUS AI retrieves integration skills before integration-related work", () => {
  assert.match(source, /retrieve the relevant integration skills before planning/);
  assert.match(source, /get_nexus_runtime_status before claiming what is currently running/);
  assert.match(source, /case "get_integration_skills"/);
  assert.match(source, /buildTaskSystemPrompt\(prompt\)/);
  assert.match(source, /AUTOMATIC INTEGRATION ROUTING/);
  assert.match(source, /37-integration skill registry \(3 connected, 34 not connected\)/);
  assert.match(source, /buildNexusIntegrationContext\(prompt, 7\)/);
  assert.equal((source.match(/buildTaskSystemPrompt\(prompt\)/g)||[]).length, 3);
});
test("NEXUS AI has an authenticated, read-only Web3 balance tool", () => {
  assert.match(source, /name: "get_web3_readonly_balance"/);
  assert.match(source, /case "get_web3_readonly_balance"/);
  assert.match(source, /requestAuthorization: string \}\)\.requestAuthorization = req\.headers\.get\("Authorization"\)/);
  assert.match(source, /nexus-web3-readonly/);
  assert.match(source, /not a private key or seed phrase/);
  assert.doesNotMatch(source, /eth_sendRawTransaction|personal_sign|sendTransaction|privateKey/);
});
test("runtime status reflects deployed native vector and queue layers", () => {
  assert.match(source, /PGMQ wakeup consumer every minute/)
  assert.match(source, /Supabase pgvector stores/);
  assert.match(source, /nexus-mcp-server Streamable HTTP/);
});

test("private agent memory is user-scoped and explicitly saved", () => {
  assert.match(source, /name: "get_my_agent_memory"/);
  assert.match(source, /call get_my_agent_memory before planning/);
  assert.match(source, /Gemini pgvector semantic retrieval when configured/);
  assert.match(source, /case "get_my_agent_memory"/);
  assert.match(source, /\.eq\("user_id", user\.id\)/);
  assert.match(source, /name: "save_my_agent_memory"/);
  assert.match(source, /case "save_my_agent_memory"/);
  assert.match(source, /Sensitive credentials or secrets cannot be stored as agent memory/);
  assert.match(source, /retrieval: "gemini_pgvector"/);
  assert.match(source, /semantic_embeddings: true/);
  assert.match(source, /retrieval: "bounded_keyword_match"/);
  assert.match(source, /semantic_embeddings: false/);
});
test("runtime status does not overstate PGMQ or vector memory deployment", () => {
  assert.match(source, /PGMQ wakeup consumer every minute/);
  assert.match(source, /Gemini Embedding 001 vectors/);
  assert.match(source, /retrieval_mode: "gemini_pgvector_with_keyword_fallback"/);
  assert.match(source, /signed_in_user_memory/);
  assert.match(source, /embedding_vectors_available: true/);
});

test("runtime status reports caller-scoped task recovery health", () => {
  assert.match(source, /retrying_count:/);
  assert.match(source, /failed_recently:/);
  assert.match(source, /attempt_count: row\.attempt_count/);
  assert.match(source, /exponential backoff and task leases/);
  assert.match(source, /5-minute task runner retained as fallback/);
});


test("OpenAI-compatible edge gateway requests cannot fall back to paid or unverified Gemini models", () => {
  assert.match(source, /free_only\?: boolean/);
  assert.match(source, /callConfiguredCompatibleAgent\(prompt, ctx, user, body\.free_only === true\)/);
  assert.match(source, /configuredProviders\.filter\(\(provider\) =>/);
  assert.match(source, /model\.endsWith\(":free"\).*model\.endsWith\("\/free"\).*model\.endsWith\("-free"\)/s);
  assert.match(source, /geminiFreeTierEnabled = Deno\.env\.get\("NEXUS_GEMINI_FREE_TIER_ENABLED"\)/);\n  assert.match(source, /if \(geminiKey && \(body\.free_only !== true \|\| geminiFreeTierEnabled\)\)/);\n  assert.match(source, /GROQ_FREE_TIER_ENABLED/);\n  assert.match(source, /provider\.freeTierConfirmed === true/);
  assert.match(source, /No verified free AI provider is currently available\. Paid and unverified fallbacks are disabled\./);
});


test("free-only compatible routing permits only opt-in Groq free-tier model IDs", async () => {
  const router = await readFile(new URL("../supabase/functions/nexus-ai-engine/_shared/nexus-provider-router.ts", import.meta.url), "utf8");
  assert.match(router, /freeTierOptInEnv\?: string/);
  assert.match(router, /freeTierModels\?: string\[\]/);
  assert.match(router, /GROQ_FREE_TIER_ENABLED/);
  assert.match(router, /"openai\/gpt-oss-120b"/);
  assert.match(router, /"openai\/gpt-oss-20b"/);
  assert.match(router, /"qwen\/qwen3\.8-27b"/);
  assert.match(router, /env\[provider\.freeTierOptInEnv\].*=== "true"/);
  assert.match(router, /\(provider\.freeTierModels \|\| \[\]\)\.includes\(model\)/);
});
