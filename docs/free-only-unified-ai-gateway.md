# NEXUS Free-Only Unified AI Gateway

## Purpose

NEXUS already supports OpenRouter, Gemini, and explicitly configured OpenAI-compatible provider adapters. This optional adapter allows one OpenAI-compatible gateway endpoint to sit in front of a self-hosted OmniRoute, LiteLLM, Bifrost, New API, Portkey Gateway, or another compatible gateway.

The gateway software is open-source, but its model compute is not automatically free. This integration is therefore **disabled by default** and only accepts an explicitly allowlisted HTTPS endpoint and a model identifier ending in `:free`, `/free`, or `-free`.

## Required server-side configuration

Configure these only as Supabase Edge Function secrets for `nexus-ai-engine`:

- `NEXUS_COMPAT_GATEWAY_API_KEY`: gateway API key.
- `NEXUS_COMPAT_GATEWAY_MODEL`: a free model ID ending in `:free`, `/free`, or `-free`.
- `NEXUS_COMPAT_GATEWAY_TOOLS_ENABLED=true`: explicit confirmation that the gateway/model supports the tool-calling request shape.
- `NEXUS_COMPAT_GATEWAY_URL`: full HTTPS URL ending in `/v1/chat/completions`.
- `NEXUS_COMPAT_GATEWAY_ALLOWED_HOSTS`: comma-separated exact hostname allowlist; must include the URL hostname.
- `NEXUS_COMPAT_GATEWAY_FREE_ONLY=true`: explicit free-only opt-in.

Do not place any of these values in frontend code, GitHub files, issues, logs, or chat messages.

## Zero-cost gateway policy

Before enabling this adapter, configure the gateway itself to:
1. Expose only free models and reject every paid model ID.
2. Disable paid fallback, automatic paid upgrades, billing-based routing, and provider-credit fallback.
3. Apply request/token limits and per-user rate limits.
4. Keep logs free of prompts, personal data, and credentials.
5. Use private authentication and HTTPS.

The model-name suffix and environment flag are guardrails, not proof that an upstream provider will never charge. A human operator must verify the gateway's routing policy and provider terms before enabling it. NEXUS must remain disabled if that cannot be verified.

## Supported gateway software candidates

- OmniRoute: https://github.com/cheaper-inference/OmniRoute
- LiteLLM: https://github.com/BerriAI/litellm
- Bifrost: https://github.com/maximhq/bifrost
- New API: https://github.com/QuantumNous/new-api
- Portkey Gateway: https://github.com/Portkey-AI/gateway

These are alternatives at the gateway layer, not five separate services to deploy together. Choose one gateway runtime. The current NEXUS Cloudflare Worker and Supabase Edge Functions do not host a persistent Node.js gateway process. No gateway host, credentials, or live upstream connection is provisioned by this code change.

## Verification

Offline tests cover disabled-by-default behavior, free-model-only checks, HTTPS, exact hostname allowlisting, and request routing. They do not prove a live provider account, model quota, or gateway host is available.
