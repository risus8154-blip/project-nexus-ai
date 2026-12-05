# NEXUS Free Provider Routing and Gateway Runtime

Last reviewed: 2026-12-05

## Current architecture

This document accompanies PR #110's complete change report, including rationale, expected effect, risk tier, test evidence, deployment status, and rollback plan.

NEXUS uses its existing Cloudflare Worker as the public, serverless OpenAI-compatible gateway and Supabase Edge Functions as the authenticated AI orchestration layer. Do not deploy a second always-on gateway merely to duplicate the same API surface.

Public endpoint:

`POST https://project-nexus-ai.risus8154.workers.dev/v1/chat/completions`

All requests must carry a valid signed-in NEXUS Supabase access token. The gateway sends `free_only: true` to the AI Engine. Paid or unverified model fallbacks are not permitted.

The AI Engine accepts an optional server-side `NEXUS_OPENROUTER_MODEL` secret. To prioritize a Gemini model through OpenRouter, set it to the exact OpenRouter model ID ending in `:free` (use the actual free Gemini slug shown in the OpenRouter model catalogue). The adapter accepts only `google/gemini-...:free` IDs, places that model first, and retains the existing free-only fallback list. Paid Gemini slugs are rejected before any provider request. The model slug is intentionally not guessed or hard-coded.

## Free inference providers

### 1. Cloudflare Workers AI — integrated, no separate provider key

- Model: `@cf/zai-org/glm-4.7-flash`
- Model card advertises function calling, reasoning, multilingual dialogue and a 131,072-token context window.
- Cloudflare's current Workers Free allocation is 10,000 Neurons/day. Exceeding the allocation causes requests to fail; it does not automatically bill the account on Workers Free.
- Cloudflare's AI changelog lists GLM-4.7-Flash among models remaining available on Workers Free.
- NEXUS uses this model only as a text-only fallback after the authenticated AI Engine returns the explicit no-free-provider-available response. It does not execute model-requested tools, access user data, or claim to perform account actions.
- The binding is `AI` in `wrangler.jsonc`; no API key or new server is required.

### 2. Groq — optional, explicit free-plan opt-in

Supported free-tier model IDs in the NEXUS allowlist:
- `openai/gpt-oss-120b`
- `openai/gpt-oss-20b`
- `qwen/qwen3.8-27b`

Groq's published rate-limit table lists the GPT-OSS 120B and 20B free-plan limits as 30 RPM, 1,000 RPD, 8,000 TPM and 200,000 TPD. Exact organization limits can vary; the provider console is authoritative. Groq documents local function calling for these models.

Required server-side Supabase Edge Function secrets:
- `GROQ_API_KEY`
- `GROQ_MODEL` (must exactly match one of the three allowlisted model IDs)
- `GROQ_TOOLS_ENABLED=true`
- `GROQ_FREE_TIER_ENABLED=true`

The free-tier flag is an explicit operator assertion that the Groq account is using the free plan. The model allowlist prevents arbitrary paid model IDs from being selected by the free-only gateway.

### 3. Google Gemini API — optional, explicit free-tier opt-in

The current Google Gemini Developer API pricing page lists `gemini-3.8-flash` as free of charge on the Free Tier. Free-tier data may be used to improve Google's products. Do not send sensitive or confidential data to this tier.

Required server-side Supabase Edge Function secrets:
- `NEXUS_GEMINI_API_KEY`
- `NEXUS_GEMINI_FREE_TIER_ENABLED=true`

NEXUS uses its existing stateless Interactions API flow with `store:false` and its permission-checked tool loop. Free-tier availability and rate limits are account/model specific and can change. If the free tier is unavailable, the request fails closed.

### Providers not activated

Cerebras trial credits may require a payment method and are not treated as a permanent free tier. NVIDIA NIM, SambaNova, Cohere, SiliconFlow and other provider plans are not automatically activated: account-level free eligibility, current quotas, and/or payment-method requirements must be verified before their keys are configured. Existing generic adapters do not mean a provider account is connected.

## Gateway runtime comparison

The following projects are open-source gateway software, not sources of free inference by themselves:

- OmniRoute: broad provider catalog, quota-aware combos, OpenAI-compatible routes, MCP/A2A and dashboard. Its own install guide recommends at least 2 GB RAM for a light chat container; larger coding-agent workloads need much more. It needs a persistent Node/Bun runtime and storage. It is not deployable as a long-running service inside a Cloudflare Worker.
- LiteLLM: MIT-licensed OpenAI-compatible proxy, broad provider support, virtual keys, budgets, retries and logs. Production setup expects a self-hosted gateway plus PostgreSQL (and optional Redis). It is not a serverless Worker module.
- Bifrost: Go-based self-hosted gateway. It still needs a persistent process/container and storage/configuration.
- New API: self-hosted API aggregation/proxy service. It needs a persistent server and database; it does not supply free model inference.
- Portkey Gateway: open-source gateway core with provider routing and retries. It still needs a Node/Bun or Docker runtime and provider credentials.

NEXUS's Cloudflare Worker already supplies the OpenAI-compatible public API. Installing a second gateway runtime would add another server, secrets and attack surface without creating additional free model capacity. Revisit OmniRoute only if a genuinely free, persistent, private host meeting its RAM and storage requirements becomes available.

## Signed-in production verification

OpenRouter response parsing accepts plain-string and structured text-part content, preserves tool calls when content is null, and does not expose reasoning fields as a final answer. Before any NEXUS tool has executed, an empty or malformed model response can try the next allowlisted free model; after tool execution begins, the request stays pinned to the selected model and does not replay the task on another provider.

The AI Chat page contains a **Test signed-in gateway** action. It obtains the current NEXUS session locally, sends one short test prompt to the same-origin gateway, retries once after a 401 using the existing refresh-token flow, and displays the provider/model result. It never prints or transmits the access token to GitHub or a third-party test runner.

A public unauthenticated smoke test cannot replace this signed-in test. The signed-in test must be initiated from an active NEXUS browser session; CI does not have a user's session and must not create fake users or collect passwords/OTPs.

## Provider observability

Successful OpenAI-compatible gateway responses expose the selected upstream in the `provider` and `provider_model` JSON fields and the `x-nexus-provider` / `x-nexus-provider-model` response headers. If an upstream does not report its model, the gateway labels it `provider_model_unreported` rather than guessing.

Cloudflare Worker logs emit structured `nexus_gateway_inference` events for successful AI Engine routing and Cloudflare fallback success, empty output, or failure. Events contain only provider, model, route, outcome and a bounded error class; they never contain prompts, bearer tokens, user IDs or provider payloads.

When the Workers AI daily free allocation/capacity is exhausted, the fallback fails closed with the original no-free-provider error. It never retries a paid model. This behavior is covered by a deterministic unit test; the actual production quota-exhaustion scenario is not forced against the live account.

## Free-only guarantees and limitations

- No paid model fallback.
- Cloudflare Workers AI Free allocation is limited to 10,000 Neurons/day.
- Groq and direct Google Gemini require separate provider API keys and their free-tier opt-in flags. Gemini via OpenRouter uses the existing OpenRouter key and requires an exact Google Gemini `:free` model ID in `NEXUS_OPENROUTER_MODEL`.
- Free-tier quotas, regional availability, model availability and provider terms may change.
- Cloudflare fallback is text-only and does not execute NEXUS tools. Tool-enabled NEXUS tasks stay on the authenticated AI Engine provider loop.
- No inference provider offers guaranteed unlimited free usage.

## Rollback

Revert the Worker fallback and remove the `ai` binding from `wrangler.jsonc`. Remove the Groq/Gemini free-tier opt-in flags from Supabase secrets if they were configured. No database schema change is required.


Operational note: inspect structured Worker events by the `nexus_gateway_inference` event name. The event intentionally excludes prompts, user identifiers, bearer tokens and upstream response bodies. Do not force live quota exhaustion as a test; validate that guard with the deterministic automated test.


## Current combined verification notes (2026-12-05)

- Supabase reports 80/80 public tables with RLS enabled. Core user-owned task, agent, department, worker mapping, semantic memory, and Paperclip mapping policies are scoped to `auth.uid() = user_id`; worker logs additionally require ownership of the linked task. This is a policy audit, not a real two-user browser isolation test.
- The project health check reports one warning: Supabase Auth leaked-password protection is disabled. The available Supabase management connection does not expose an Auth password-security setting action; enable this in Supabase Dashboard → Authentication → Settings → Password Security. Do not claim it is fixed until the dashboard setting is confirmed.
- 22 active Cron jobs were visible, including the five-minute worker runner, six-hour task seeder, and minute queue wakeup. The Paperclip company mapping table has zero rows, and no Paperclip host/token/company is configured.
- Four historical public-research tasks remain failed after OpenRouter daily free quota exhaustion or upstream timeouts. They were not replayed automatically.
- Recent function logs included three ingestion/runtime TypeErrors for `.upsert(...).catch is not a function`; the function identity was not exposed by the available log query fields, so the source owner must be identified before changing a live ingestion function.
- CI/HTTP smoke tests are not equivalent to signed-in end-to-end inference or a live Cloudflare Workers AI fallback inference. Those tests require the user's active browser session or a dedicated safe provider test path.


## OpenRouter Google/Gemini availability note (checked 2026-12-05)

OpenRouter's current Google catalogue documents many Google models, but its free-model FAQ currently names Gemma 4 26B A4B and Gemma 4 31B as the free Google models. Gemma is not Gemini. Its free-model collection also explains that `:free` models are rate-limited (20 RPM / 50 RPD by default, with a higher daily limit after a qualifying credit purchase). Do not assume a Gemini model is free merely because it is served by Google or through OpenRouter.

Consequently, `NEXUS_OPENROUTER_MODEL` is a guarded, future-compatible free-Gemini override, not proof that an eligible Gemini `:free` model is currently available. The live free-only route remains on OpenRouter's generic free router and other verified free variants unless the user's exact Gemini slug is listed by OpenRouter with zero pricing and `:free`. A paid Gemini model must never be passed through the `free_only: true` route. A future paid-model mode would require separate explicit operator opt-in and an account budget decision; it is not enabled by this change.

Official catalogue references:
- https://openrouter.ai/google/
- https://openrouter.ai/collections/free-models/
