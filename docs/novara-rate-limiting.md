# NOVARA Worker rate limiting — Staging trial

## Scope and identity

This trial is enabled only by `NOVARA_RATE_LIMITING_REQUIRED: "true"` and the two `ratelimits` bindings in `wrangler.staging.jsonc`. The Production config (`wrangler.jsonc`) has neither the flag nor either binding. The Preview config also leaves the feature disabled.

Rate-limit keys are formed only from a server-verified Telegram user ID (`telegram:<id>`). The session endpoint verifies Telegram `initData` before consuming either allowance. Other authenticated endpoints verify the signed NOVARA session token before consuming the common API allowance. No device fingerprint or persistent IP identity is collected.

## Initial Staging thresholds

| Allowance | Threshold | Applied to |
| --- | ---: | --- |
| Authenticated API | 60 requests / 60 seconds | `/api/me`, `/api/profile`, `/api/referral/apply`, `/api/mine`, `/api/tap`, `/api/challenge/solve`, and successful `/api/session` identity verification |
| Session creation | 10 requests / 60 seconds | `/api/session` only, after valid Telegram signature verification |

A session request consumes one unit from both allowances. A request above a threshold receives HTTP 429 and `Retry-After: 60`. If Staging says rate limiting is required but a binding is absent, malformed, or unavailable, the request fails closed with HTTP 503 before reaching Supabase.

The two namespaces currently use IDs `2026121601` and `2026121602`. Cloudflare requires each namespace ID to be unique across the account. The repository cannot verify IDs used by Workers configured directly in the Cloudflare dashboard, so **check these two IDs against every existing Worker in the Cloudflare account before the first Staging deployment**. Do not reuse a namespace ID that is already assigned elsewhere.

## Important accuracy limitation

Cloudflare's built-in Workers Rate Limiting API is approximate and maintains separate counters per Cloudflare location, with updates propagated in the background. A brief burst can exceed a threshold, and a player's activity in different locations is not combined into a strict worldwide quota. Treat this as an abuse/friction control, not as the authoritative protection for NOVARA balances, mining cooldowns, idempotency, referrals, or wallet invariants. Those remain enforced by the database.

For a strict global quota, evaluate a Durable Object-backed limiter separately and load-test it before adoption.

## Deployment gates

- Pull-request validation runs static checks and tests; the current Staging E2E workflow does not deploy the shared Staging Worker from pull requests.
- The shared Staging deployment workflow runs from `main`, using `wrangler.staging.jsonc` and Staging-only secrets/resources.
- Production `wrangler.jsonc` remains without these bindings. Production deployment remains manually gated by its existing workflow.
- Do not deploy this configuration to Production or copy these rate-limit bindings into the Production config as part of this trial.
