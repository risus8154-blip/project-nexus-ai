# NEXUS OpenAI-Compatible Edge Gateway

## What this is

NEXUS exposes a limited OpenAI Chat Completions-compatible endpoint on the existing Cloudflare Worker:

`POST https://project-nexus-ai.risus8154.workers.dev/v1/chat/completions`

The Cloudflare Worker is serverless. It does not run a persistent Node.js process and does not require a separate always-on host. Static NEXUS website assets continue to be served through the existing Workers Assets binding.

## Authentication

- Send a signed-in NEXUS Supabase access JWT as `Authorization: Bearer <access_token>`.
- The Worker forwards that token to the existing JWT-protected `nexus-ai-engine` Edge Function.
- The Supabase publishable key is public configuration, not a secret.
- Do not use a service-role key, provider API key, password, or static shared secret as the caller token.
- Requests without a valid JWT are rejected.

## Supported request shape

```json
{
  "model": "nexus/free",
  "stream": false,
  "messages": [
    { "role": "system", "content": "Be concise." },
    { "role": "user", "content": "Hello" }
  ]
}
```

Supported models: `nexus`, `nexus/free`, `nexus/auto`. These are NEXUS routing labels, not model-provider names.

The endpoint returns a non-streaming `chat.completion` JSON response. It currently supports text-only messages. Streaming, multimodal message content, client-defined tools/functions, and arbitrary provider/model selection are rejected.

## Free-only enforcement

The Worker sends `free_only: true` to the authenticated AI Engine. In this mode:
1. The AI Engine tries only its explicitly free OpenRouter model routes.
2. Compatible provider fallbacks are eligible only when the configured model ID ends in `:free`, `/free`, or `-free`.
3. Gemini and other unverified/non-free fallbacks are skipped.
4. If no eligible free provider accepts the request, NEXUS returns an error; it does not upgrade to a paid model.

Model suffixes are guardrails, not independent proof of provider billing terms. The upstream provider's free-tier terms and quotas still apply.

## Free-tier runtime constraints

- Cloudflare Workers Free has request and CPU limits; this gateway performs only request validation and a network proxy.
- Supabase Edge Functions Free has memory, CPU, and wall-clock limits; long-running requests can time out.
- No persistent Node.js server, extra VM, paid hosting, or provider subscription is required for this serverless route.
- Provider model compute is not unlimited and may be rate-limited or unavailable.

## Security

- Same-origin browser CORS only.
- Supabase JWT authentication is required.
- User-supplied upstream URLs and provider credentials are never accepted.
- The Worker does not log prompt bodies or bearer tokens.
- Cache-Control is set to no-store.
- NEXUS's internal permission-checked tool policy remains in effect; caller-supplied tools are rejected.

## Verification

Offline tests cover authentication, message conversion, free-only model labels, disabled streaming, rejected client tools, CORS, error propagation, and static-asset routing. A live signed-in request must still be tested with a real NEXUS session; no user token is stored in this repository or CI.

## Rollback

Revert the gateway Worker entrypoint and restore the previous assets-only `wrangler.jsonc`. The existing Supabase AI Engine remains independently deployable.
