# NEXUS AI Source Expansion

## Purpose

Create a broad, provider-neutral catalogue of useful open-source AI frameworks, model runtimes, retrieval systems, tool protocols, evaluation/security tools, observability systems, and hosted inference adapters. This is a candidate registry, not a claim that every project is installed, free to run, or production-ready.

## Current verified baseline

- The recovered `nexus-model-discovery` Edge Function already queries Hugging Face model metadata and GitHub repositories.
- The existing AI Engine source has OpenRouter and Gemini fallback paths, but live provider execution has not been verified in this audit.
- The live `nexus_ai_models` table was previously observed with zero rows.
- No worker-runner or model-discovery cron schedule was found in the prior read-only audit.
- The current low-cost architecture is Supabase Edge Functions + Cloudflare Workers; heavyweight inference should remain remote/optional.

## Catalogue coverage

The machine-readable registry at `config/ai-source-catalog.json` currently includes 48 source candidates and 20 provider adapters. A read-only GitHub metadata audit workflow checks repository reachability, archive status, upstream SPDX license, stars and last-push age. The audit does not clone or execute repositories. It runs on pull requests, manual dispatch and weekly after the workflow is available on the default branch.

Candidate entries include:

- Agent orchestration and multi-agent frameworks: LangGraph, LangChain, CrewAI, Microsoft Agent Framework, OpenAI Agents SDK, Google ADK, PydanticAI, smolagents, Mastra, Agno.
- Model routing and runtimes: LiteLLM, Hugging Face Hub, Ollama, llama.cpp, vLLM, Transformers.
- RAG, embeddings, memory and vector search: LlamaIndex, Haystack, RAGFlow, Sentence Transformers, Chroma, Qdrant, pgvector, Mem0.
- Tool and browser integrations: MCP SDKs, FastMCP, Playwright, browser-use, Crawl4AI.
- Evaluation and observability: DSPy, Ragas, promptfoo, Langfuse, Phoenix, BrowserGym.
- Provider adapters: existing OpenRouter/Gemini plus candidate Hugging Face, Groq, Cerebras, Cloudflare Workers AI, Together, Fireworks, DeepInfra, Mistral, Cohere and Replicate.

## Required integration lifecycle

1. Discover metadata only from documented public APIs and official repositories.
2. Normalize source IDs, repository URLs, model/provider identifiers and timestamps.
3. Deduplicate before persistence.
4. Verify repository activity, release status, SPDX license, model-card license, terms, provenance and known vulnerabilities.
5. Distinguish source-code license from model weights, datasets, hosted inference terms and commercial-use restrictions.
6. Test adapter compatibility, rate limits, context window, tool calling, structured output, latency, privacy and failure behavior.
7. Run tests in an isolated branch/environment. Do not execute untrusted repository code in the main application or CI with secrets.
8. Keep new sources disabled until they pass checks. A discovery result must never automatically become an active model.
9. Route only to providers whose credentials are configured server-side and whose cost/quota policy is known.
10. Log provider, model, version, latency, usage, errors and fallback decisions without storing secrets or unnecessary prompt data.

## Safety and cost rules

- Free/open-source source code does not mean free hosted inference or free compute.
- Never download or run arbitrary GitHub code automatically.
- Never run model weights on the user's current 8 GB RAM/no-GPU PC as a default.
- No secrets in the browser, repository, logs, PR descriptions or catalogue.
- Do not add paid services, create paid cloud resources, change production database/Auth/security settings, schedule live workers, merge PRs or deploy without the required approval.
- Keep external actions permission-gated and require human approval for consequential writes.
- Re-check upstream licenses at the exact version selected; this catalogue's license field is a discovery hint, not legal advice.

## Implementation status

This PR adds the source catalogue and documentation only. It does not install dependencies, change the live Edge Function, write to Supabase, activate a provider, create a cron job, or deploy the website. Runtime integrations must be implemented and tested incrementally after the source-of-truth architecture and database contract are verified.

## References

- Hugging Face Inference Providers: https://huggingface.co/docs/inference-providers
- Hugging Face model/provider discovery API: https://huggingface.co/docs/inference-providers/en/hub-api
- LangGraph: https://github.com/langchain-ai/langgraph
- CrewAI: https://github.com/crewAIInc/crewAI
- Microsoft Agent Framework: https://github.com/microsoft/agent-framework
- PydanticAI: https://github.com/pydantic/pydantic-ai
- LlamaIndex: https://github.com/run-llama/llama_index
- Haystack: https://github.com/deepset-ai/haystack
- MCP specification and SDKs: https://github.com/modelcontextprotocol


## Upstream metadata audit

Run `node scripts/nexus-source-upstream-audit.mjs` in a Node 22 environment with network access. The GitHub Actions workflow `.github/workflows/nexus-ai-upstream-audit.yml` performs this read-only audit automatically on PR/push and weekly on the default branch. It uses the built-in GitHub Actions token only for public metadata API quota, and writes a summary to the Actions job summary.

The audit never changes the catalogue, database, provider activation state or production configuration. Unreachable/private/rate-limited repositories are reported as unverified. License mismatches are flagged for human review; no license is silently overwritten. The catalogue's UNVERIFIED marker means exactly that: do not integrate until checked.


## Guarded provider adapter layer (prepared, not active)

The optional TypeScript adapter module at `supabase/functions/_shared/nexus-provider-router.ts` contains fixed-endpoint adapters for Groq, Cerebras, NVIDIA NIM, Mistral, Together AI, Fireworks, DeepInfra and SambaNova. A provider is returned as configured only when all three server-side environment values are present: its API key, a model ID, and an explicit `*_TOOLS_ENABLED=true` opt-in. Endpoints are hard-coded allowlist entries; callers cannot supply arbitrary URLs. Credentials are never returned from the configuration function.

The module is now wired into the AI Engine source branch as an optional fallback between OpenRouter and Gemini. It remains dormant unless server-side API key, model ID and explicit tool-compatibility opt-in are configured. No provider secrets were read or created, and no provider was activated. Deno unit tests use a mocked fetch and no real API keys or network calls. A dedicated CI workflow type-checks the full AI Engine entrypoint and runs the offline adapter tests.


## Safe fallback behavior

Provider failover is allowed only before any tool has executed. If an upstream provider fails after a tool action may have run, the engine stops and returns an error instead of replaying the same user request against another provider. This avoids duplicate database writes from retrying a partially completed agent turn. The same guard is applied to OpenRouter and the new compatible-provider chain.
