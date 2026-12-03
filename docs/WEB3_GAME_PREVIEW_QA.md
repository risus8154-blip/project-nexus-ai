# NEXUS Web3 Games Center — Preview QA

Verified: 2026-12-03 (UTC)
Pull request: https://github.com/risus8154-blip/project-nexus-ai/pull/50
Last independently fetched preview: https://776f02aa-project-nexus-ai.risus8154.workers.dev
Cloudflare preview deployment commit reported: `a632f57`
Production URL: https://project-nexus-ai.risus8154.workers.dev

## Preview and production page verification

The Cloudflare PR preview was fetched successfully. Its rendered page includes the Web3 Game Operations Center, local game tracker, discovery panel, directory links, read-only wallet panel and explicit zero-active-game-agent status.

The production URL was fetched separately. Its rendered content did not include the Web3 Game Operations Center. The feature remains preview-only; no production page or Supabase resource was changed.

The HTML extraction service omits form controls, so the preview fetch is not claimed as a direct visual/interactive proof of every form field. Browser behavior is tested separately below against the exact branch HTML snapshot.

## Game-specific cover artwork

- Each tracked game card has its own 16:9 image slot and a designed fallback.
- When no manual cover is supplied, NEXUS requests normalized image metadata for the game's HTTPS official-site URL through Microlink.
- Users can paste, save, replace, or clear a direct HTTPS cover URL per game.
- Images use lazy loading and `referrerPolicy=no-referrer`; broken images switch to the fallback.
- Automatic metadata lookup has an eight-attempt per-browser / UTC-day cap and a 15-second request timeout. The tracker remains usable if the provider fails or returns no image.
- Cover URLs are saved in browser-local storage and included in the proposed user-owned cloud-sync table/payload. Cross-device cloud sync remains disabled until the draft schema is separately reviewed and deployed.
- The PostgreSQL draft-schema test verifies HTTPS-only cover-image persistence.

Microlink documents its browser-callable metadata API, normalized `data.image.url` field, and a free 25-request/day tier with no API key or card:
- https://microlink.io/docs/api/getting-started/overview
- https://microlink.io/pricing

The automated browser test mocks the Microlink response. It verifies NEXUS's handling of the metadata response, but does not consume the real Microlink quota or prove the provider's live response for every game site.

## Real-browser interaction validation

Latest fully passing code/test revision: `5c68777497bf5dc594e26604bef4e3dba475da21`.
Browser E2E CI run: https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47086847551

A Chromium browser suite runs in GitHub Actions against the branch's actual `index.html`, served through an isolated local HTTP server. It uses a fresh browser context, an unauthenticated test fixture, mocked Microlink/image responses, and blocks other external requests. It uses no credentials, live wallets, game accounts, production Supabase or real Microlink quota.

**17 browser E2E assertions passed:**
1. Open the Games Center and confirm the cover URL input.
2. Add a game with a manual HTTPS cover and render the corresponding image on its card.
3. Replace and save a game's cover.
4. Change the per-game tracking status.
5. Save and retain progression/strategy notes.
6. Verify search and stage filters.
7. Prepare the correct game's AI strategy prompt in Chat without auto-sending it.
8. Mock official-site metadata and verify automatic cover lookup saves the returned image to the matching game.
9. Reject non-HTTPS cover URLs without creating an invalid entry.
10. Show the safe fallback when a cover image returns an error.
11. Refresh the browser and verify game + cover metadata persist in local storage.
12. Remove one tracker entry without deleting other games.

## CI and database test evidence

For revision `5c68777497bf5dc594e26604bef4e3dba475da21`:
- Frontend HTML/inline-JavaScript validation: **success**.
- NEXUS baseline checks: **success**.
- Static Web3 Games Center safety checks: **26/26 passed**.
- Chromium browser E2E: **17/17 passed**.
- Deno worker-runner safety, research-feed and Web3 game-discovery tests: **success**.
- Disposable PostgreSQL 17 draft-schema application: **success**.
- Cover-image HTTPS constraint and persistence, watchlist RLS owner isolation, role grants, discovery idempotency and Cron SQL checks: **success**.
- Deno type-check of the recovered Edge Function set: **success**.
- Cloudflare Workers build check: **success** (a build check is not itself a production deployment).

## What remains unverified

- Authenticated discovery against the hosted Supabase Edge Function using a real signed-in account.
- Account sync and cross-account isolation through live Supabase Auth/PostgREST. The disposable PostgreSQL harness tests PostgreSQL/RLS rules but is not a full hosted Auth/PostgREST emulator.
- A live Microlink request from an actual user's browser to an actual game website.
- A full signed-in interaction run against the hosted Cloudflare preview.

## Release blockers and safety boundary

1. Reconcile the incomplete historical Supabase migration ledger before any production DDL.
2. Validate dual-auth function behavior and cloud-sync API behavior in an isolated Supabase Auth/PostgREST environment.
3. Obtain separate explicit release approval before merging, applying production schema/grants, replacing the active Edge Function or enabling Cron.
4. After approval, deploy each layer separately and verify production URL, function version, RLS behavior and scheduled job.

No CAPTCHA/anti-cheat/KYC/region/rate-limit bypass, autonomous game-playing agent, automatic signup/login, reward claim, wallet signature or transfer is implemented. No live database schema, Edge Function v2 or Cron schedule has been deployed. PR #50 remains open/draft and production remains unchanged.

## Cost boundary

No paid Supabase branch was created. PostgreSQL schema/RLS checks use the disposable PostgreSQL 17 GitHub Actions service container. The browser test uses the runner's preinstalled Chrome and a temporary `playwright-core` install; no paid hosted browser automation service was used. The repository is private, so GitHub Actions consumes included compute allowance and usage beyond that allowance may be billed; the remaining allowance is not visible to this workflow.


## Latest verification addendum — 2026-12-03 (UTC)

The earlier preview verification above refers to older commits and must not be treated as proof for the current PR head.

- Current PR head at this check: `2322b79a80648761d869e07798e87c65f8fe06d4`.
- Latest Cloudflare preview deployment comment currently available reports commit `e433d440f638848ef4dfe9e8c2fe8a4c9d93dd45` and URL https://61321709-project-nexus-ai.risus8154.workers.dev. This is **not** the current PR head.
- The current PR head's Cloudflare preview has not been independently verified. The older preview URL must not be presented as containing the latest commit.
- Current-head CI: frontend validation, backend source validation and self-improvement CI all succeeded.
- Current-head browser E2E: **19/19 passed**; static Games Center safety checks: **26/26 passed**.
- Signed-out cloud-sync regression: the UI rejects cloud sync with the expected sign-in error and preserves all three local game entries.
- Hosted Supabase read-only check: project healthy; production `nexus-game-discovery` remains v1 with platform JWT verification enabled. An unauthenticated request returned HTTP 401.
- Production catalog check: the three proposed Games Center tables are absent and the six-hour discovery Cron job count is zero. No production schema or Cron change was made.
- Hosted signed-in Auth/PostgREST cloud-sync behavior remains unverified. The live Microlink provider response also remains unverified because browser tests mock that provider.
- PR #50 remains open/draft/unmerged. No production deployment or migration was performed.

## Latest PR-head deployment and CI check — 2026-12-03 (UTC)

- Current PR head: `cec4ddc331e4d46f0a5109cae4d1375eb414bcc5` (documentation-only follow-up to the previously tested feature code).
- Cloudflare's latest PR comment reports **Deployed** for this exact commit and provides preview URL https://a9eaecf8-project-nexus-ai.risus8154.workers.dev (deployment ID `a9eaecf8-fa18-4556-83d4-fa08051534de`). This confirms Cloudflare deployment status, not successful page rendering or interactive QA.
- An independent fetch attempt from the current verification environment could not resolve the preview host (temporary DNS failure); therefore the latest preview's rendered page and interactive controls remain unverified here.
- All three GitHub Actions workflows for this exact PR head completed successfully: Frontend Validation, Backend Source Validation, and NEXUS Self-Improvement CI. Run IDs: `47091439576`, `47091439590`, and `47091439598` respectively.
- The 19/19 Chromium E2E and 26/26 static safety results belong to the previously tested feature-code revision `2322b79a80648761d869e07798e87c65f8fe06d4`; the current commit changes this QA document only and did not alter the tested application code.
- Production status is unchanged: PR remains open/draft/unmerged; no production database migration, Edge Function replacement or Cron activation was performed.


## Migration-ledger reconciliation follow-up — 2026-12-03 (UTC)

- The apparent two-row migration-history mismatch has been narrowed and source-reconciled on the repository's `main` branch: commit `f335039feb2b24f5b5cb2910ce052065d7c9fb61` recovered the exact SQL statements from the live `supabase_migrations.schema_migrations` rows into `supabase/migrations/`, with SHA-256 checksums in `manifest.json`.
- The latest main-branch migration snapshot documentation confirms that both recovered versions/names match the live ledger. This is a **recovered two-entry ledger**, not a full reconstruction of all production DDL: 66 public base tables, 5 views, 12 functions and 81 RLS policies exist, and the origin of all schema objects beyond those two recorded migrations remains unresolved.
- The recovery is source-only. It did not execute DDL, reset migration history, repair migration versions, or push migrations to production. The snapshot verifier is included in CI.
- Current PR head at this update: `8eba5345a3a4969285c695a4699511e053ec0a94`; its three CI workflows (Frontend Validation, Backend Source Validation and Self-Improvement CI) all completed successfully.
- The current preview URL reported for commit `cec4ddc` remains deployed, but the current PR head has no independently verified rendered-page result in this environment. Do not treat deployment status as browser QA.
- Therefore the old blocker wording “reconcile the incomplete historical migration ledger” is superseded: the two-row ledger is now recovered and checksum-verified. The remaining database prerequisite is a **complete schema-only baseline/reconciliation** for objects not represented by the ledger, followed by isolated hosted Auth/PostgREST tests. No production DDL, Edge Function replacement, Cron activation or PR merge was performed.


## Catalog-baseline progress — 2026-12-03 (UTC)

- Captured a fresh read-only production catalog inventory on PostgreSQL 17.12 at 2026-12-03 11:12:06 UTC.
- Inventory confirms 66 public base tables, 5 public views, 12 public ordinary functions, 81 public RLS policies and 328 public constraints. All 66 public base tables reported RLS enabled; no public table with RLS disabled was returned.
- The recorded migration ledger still contains exactly the two recovered entries documented above.
- Added `docs/SUPABASE_PRODUCTION_CATALOG_BASELINE_2026-12-03.md` to this PR. It records public table/view names, function security metadata, advisor findings and the remaining schema-export/reconciliation steps.
- **Important limitation:** this is a catalog inventory checkpoint, not a complete restorable schema-only dump. It does not yet include every CREATE statement, index, trigger, type, grant, extension or platform-managed object, and it does not prove full schema provenance. Production DDL remains blocked.
- Supabase security advisor still reports two public SECURITY DEFINER functions callable by anon/authenticated (`handle_new_user()` and `rls_auto_enable()`) and leaked-password protection disabled. These are recorded for a separate dependency-aware remediation review; no settings or grants were changed.
- Cloudflare reports the previous PR head `857d617` as deployed at https://ae402c35-project-nexus-ai.risus8154.workers.dev, but the preview is not independently fetchable from this verification environment (DNS resolution failure). This is deployment status only, not rendered-page/browser verification.
- The catalog-baseline documentation commit is `7ac2a967399f99eadb94df320e0f8c3d51037f15`. CI and Cloudflare preview status for this new head must be checked separately.
- No production schema, Edge Function, Cron schedule, Auth configuration, or PR merge was changed.
