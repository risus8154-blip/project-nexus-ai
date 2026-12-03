# NEXUS Web3 Games Center — Preview QA

Verified: 2026-12-03 (UTC)
Pull request: https://github.com/risus8154-blip/project-nexus-ai/pull/50
Latest preview URL: https://9ba0272b-project-nexus-ai.risus8154.workers.dev
Latest preview deployment commit: ddeb8c164fd25e81f6a4a58106e68e497bc07b66

## Browser-rendered page verification

The Cloudflare PR preview for commit `ddeb8c164fd25e81f6a4a58106e68e497bc07b66` was confirmed as deployed by the Cloudflare GitHub PR bot and fetched successfully. Its rendered content includes:
- Web3 Game Operations Center heading and safe-operations explanation.
- Local game tracker and stage filters.
- Public game discovery panel and recent-leads area.
- GameFi directory links.
- Read-only wallet status panel.
- Explicit status that no game automation connector is active.

The production URL https://project-nexus-ai.risus8154.workers.dev was fetched in the same verification request. Its rendered content did not include the Web3 Game Operations Center section. Therefore the feature is preview-deployed, not production-live.

## Game-specific cover artwork update — 2026-12-03

- Added a cover image slot to every tracked game card.
- On game creation, NEXUS attempts to fetch the official site's normalized Open Graph image using Microlink's free metadata endpoint (no API key is embedded in the site).
- Users can paste a direct HTTPS image URL, save/replace it per game, or retry automatic discovery for an existing tracker.
- Images use lazy loading, no-referrer requests, and an in-card fallback when the image is absent or fails to load.
- Automatic lookup is limited to eight attempts per browser per UTC day; if the free endpoint is unavailable or its quota is exhausted, the game tracker remains usable and a manual URL can be supplied.
- Cover image URLs are included in the draft cloud-watchlist schema and account-sync payload; they will sync across devices only after the draft schema is separately reviewed and deployed.
- The disposable PostgreSQL test now checks that cover URLs persist and that non-HTTPS cover URLs are rejected. Source-level UI checks were expanded to cover automatic lookup, manual override, lazy image loading, failure fallback and cloud payload mapping.

## Latest game-cover validation — 2026-12-03

Latest tested PR head before this documentation-only update: `549fe8c489f70c215db0d52e892939fb902b05ef`. The current branch head includes a later QA documentation update.

- Latest Cloudflare preview deployment reported by the PR integration: `a632f57`, URL https://776f02aa-project-nexus-ai.risus8154.workers.dev
- The preview URL was fetched successfully and its rendered page contains the Web3 Game Operations Center. The HTML extraction service omits form controls, so this fetch does not independently confirm that cover-image inputs and buttons are visibly rendered.
- Frontend validation and inline-JavaScript validation: **success**.
- Backend source validation: **success**, including 26 Web3 UI safety assertions, Deno tests/type checks, PostgreSQL 17 draft-schema application, user-owned RLS, grants, HTTPS cover-image constraint, watchlist cover persistence and Cron SQL checks.
- NEXUS baseline checks: **success**.
- Cloudflare Workers Build check: **success**; it is not evidence of a production deployment.
- Interactive add/edit/remove/filter tests and Microlink image lookup from a real browser remain unverified. The available hosted browser automation service is paid, so it was not used for this zero-cost validation path.
- Production remains unchanged. PR #50 is open/draft; no schema, Edge Function or Cron change has been applied to production.
- Microlink documents its free metadata API as callable directly from a browser, with 25 requests/day and no API key or credit card. NEXUS locally caps automatic attempts at 8 per UTC day. This is documentation-level provider confirmation, not an end-to-end successful cover fetch: https://microlink.io/docs/api/getting-started/overview and https://microlink.io/pricing.

## Real-browser interaction validation — 2026-12-03

Latest fully passing code/test revision: `5c68777497bf5dc594e26604bef4e3dba475da21`.

A Chromium browser E2E suite now runs in GitHub Actions against the branch's actual `index.html`, served from an isolated local HTTP server. The test uses a fresh browser context, hides only the login overlay in its unauthenticated test fixture, clears test storage at start, mocks Microlink and image responses, and blocks other external requests. It does not use real login credentials, external wallets, game accounts, production Supabase, or Microlink quota.

**17 browser E2E assertions passed:**
- Open the Web3 Games Center and confirm its cover URL field exists.
- Add a game with a manual HTTPS cover and render the matching cover.
- Replace/save the cover, update per-game status, and save strategy notes.
- Verify search and stage filters.
- Prepare the game's AI strategy prompt in Chat without auto-submitting it.
- Mock the official-page metadata response and verify automatic cover lookup saves the returned image to that game's tracker card.
- Reject non-HTTPS cover URLs and do not create an invalid tracker entry.
- Verify broken images render the designed fallback.
- Reload the browser and verify game + cover metadata remain in local storage.
- Remove one game without removing the other entries.

CI evidence for this revision:
- Frontend HTML/inline-JavaScript validation: **success**.
- NEXUS baseline checks: **success**.
- 26 static Web3 UI safety assertions: **success**.
- 17 real-Chromium browser E2E assertions: **success**.
- Deno worker-runner safety, research-feed and game-discovery tests: **success**.
- PostgreSQL 17 draft schema, HTTPS cover-image persistence, RLS owner isolation, grants, discovery idempotency and Cron SQL: **success**.
- Deno type-check across recovered Edge Functions: **success**.
- Cloudflare Workers build check: **success**.

This browser E2E uses a local snapshot of the branch's HTML, not a real logged-in user session against the hosted preview. Authenticated Supabase discovery and cloud sync/account isolation remain unverified. The last independently fetched PR preview is `https://776f02aa-project-nexus-ai.risus8154.workers.dev` (Cloudflare reported deployment commit `a632f57`); form controls are omitted by the page-extraction service, so it is not claimed as a full live-preview interaction test. Production remains unchanged and PR #50 is still open/draft.

## What this check does not prove

- Interactive browser actions (add/edit/delete game, filters, scan button, strategy-prompt handoff, cover-image lookup and cloud-sync button) have not been exercised end-to-end.
- Authenticated discovery calls against the hosted Supabase function have not been proven.
- Supabase cloud sync is unavailable until the proposed schema is reviewed and deployed.
- The PR preview is a Cloudflare preview deployment, not the production deployment.
- No 24×7 game-playing agent, automatic signup/login, reward claim or wallet transaction automation is active.

## Release blockers

1. Complete interactive preview QA with a signed-in test account and confirm no cross-user data leakage.
2. Reconcile the incomplete historical Supabase migration ledger before any production DDL.
3. Validate the dual-auth function and schema against a local Supabase stack or an isolated equivalent; the disposable PostgreSQL CI harness is not a full Auth/PostgREST emulator.
4. Obtain explicit release approval before merging, applying production schema/grants, replacing the active Edge Function or enabling Cron.
5. After release approval, deploy each layer separately and verify the actual production URL, function version, RLS behavior and scheduled job.

## Cost boundary

No Supabase branch was created. Routine PostgreSQL/RLS SQL checks use the disposable PostgreSQL 17 GitHub Actions service container. GitHub Actions usage beyond the repository owner's included allowance may be billed; the remaining allowance is not visible to this workflow.

## Latest CI and account-isolation update

Latest fully tested code revision: `ddeb8c164fd25e81f6a4a58106e68e497bc07b66`. The branch head currently includes a later documentation-only commit.

- Frontend Validation passed, including the dashboard runtime and failure-handling step.
- Backend Source Validation passed, including 16 Web3 UI source assertions, Deno tests/type checks, disposable PostgreSQL 17 schema application, grants, RLS isolation, discovery idempotency and Cron SQL checks.
- NEXUS baseline/self-improvement checks passed.
- Cloudflare Workers build check passed; this is a build check and is not evidence of a production deployment.
- Cloud watchlist deletion now scopes the request by both authenticated `user_id` and `official_url`, with a regression assertion.
- Latest preview is now confirmed deployed for the tested code revision; the preview URL above is the current deployment URL.
- Interactive UI E2E and hosted Supabase Auth/PostgREST tests remain unverified; no live schema, function-v2 or Cron deployment was performed.
