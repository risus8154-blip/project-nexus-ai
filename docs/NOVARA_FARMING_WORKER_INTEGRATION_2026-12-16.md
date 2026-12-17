# NOVARA Farming Worker Integration — 2026-12-16

## Additive integration completed on this branch

- Added `worker/farming-routes.js`, an isolated router containing the 13 Farming route handlers extracted from the reviewed Farming source Worker.
- Wired the route module into the clean-main `worker/index.js` through the existing primary Worker security boundary. It reuses the existing JSON parser, Supabase RPC transport, signed Telegram session verification, and response helper.
- Kept the primary Worker as the owner of origin checks, global backend configuration checks, exception handling, and security headers.
- Restored the fail-closed `POST /api/championship/eligibility` endpoint using an HMAC digest of the Cloudflare client IP and the existing server-side claim RPC. No browser fingerprinting is added.
- Added route registry contract coverage and updated the cooking test to inspect the extracted route module.
- Updated the Farming CI path filters for both Worker route files on pull requests and integration-branch pushes.

## Registered Farming routes

1. `POST /api/farming/state`
2. `POST /api/farming/upgrade`
3. `POST /api/farming/action`
4. `POST /api/farming/fruit-action`
5. `POST /api/farming/workshop`
6. `POST /api/farming/fishing`
7. `POST /api/farming/cook`
8. `POST /api/farming/animals`
9. `POST /api/farming/market`
10. `POST /api/farming/sell`
11. `POST /api/farming/delivery/claim`
12. `POST /api/farming/chore/claim`
13. `POST /api/farming/daily-reward/claim`

## Important remaining release gates

- The Farming SQL set has **not** been replayed against a disposable PostgreSQL instance. The current clean-main branch contains only selected source migrations; this does not prove that all RPCs and tables exist in either Supabase project.
- Do not apply the full 44-file Farming/Championship migration set to shared Staging or Production until a dependency-ordered migration plan and clean disposable PostgreSQL 17 replay pass.
- Verify every RPC name and parameter signature in the Worker against the final migration schema, then run Worker route integration tests against a disposable database.
- Reconcile the unified Farming/Mining wallet read path before enabling live economy: source Farming Worker used `novara_farm_wallet_adjustment`, while clean-main `/api/me` currently uses `novara_wallet_balance_adjustment`. Do not blindly call both or change the balance calculation until the migration definitions prove whether these adjustments overlap.
- The current CI workflow builds the frontend and runs contract/unit tests; it does not yet prove live Supabase compatibility, Cloudflare deployment behavior, multiplayer concurrency, or production performance.
- Phaser, RexUI, and FarmScene are dynamically imported only after the app enters the ready/preview state. CI build run 33 verified the initial app chunk at ~111 KB, React vendor at ~193 KB, and FarmScene at ~151 KB; the deferred Phaser (~1.21 MB) and RexUI (~933 KB) chunks are separate. Gzip sizes for Phaser/RexUI are ~332/~226 KB. Production source maps are disabled, and the final build plus all 126 tests passed.
- No production deployment, merge to `main`, or shared Supabase write was performed.

## Preservation

The primary Worker’s existing Telegram authentication, Mining route, wallet balance adjustment, referral and security handlers were not replaced. Ludo and fingerprinting remain excluded. Farming actions continue to derive the Telegram identity from the signed server session, never from a client-supplied user ID.


## Verification update — 2026-12-16 (latest integration PR head)

The earlier release-gate bullets above describe the state at the time of the initial extraction review. Subsequent CI now provides the following disposable/static evidence:

- Full dependency-ordered replay of all **49 Staging Farming/Championship migration history entries** passed in GitHub Actions run [49702440021](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440021). This was an isolated disposable PostgreSQL job, not a shared Staging or Production migration.
- Farming frontend TypeScript/Vite build and all **126 unit tests** passed in run [49702440012](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440012).
- Farming wallet PostgreSQL contract passed in run [49702440112](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440112); wallet privilege-remediation disposable test passed in run [49702440014](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440014).
- CodeQL, Security CI, supply-chain scan, full-history secret scan, XP-cap recovery, and retired-multiplayer cleanup tests all passed on the same PR head.
- The Staging Worker E2E workflow's static checks passed, but its actual staging-e2e deployment job was **skipped** by the PR safety guard (run [49702440093](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440093)). No live Worker/Supabase E2E is claimed.

Remaining release gates: validate every Worker RPC signature against the replayed schema and exercise the routes against a disposable database; perform browser/mobile gameplay smoke tests; complete realistic concurrency/load testing; resolve the inactive 45-day economy versus 3B shared-pool budget policy; obtain separate approval before any shared Staging migration, merge, or Production deployment. Mining and shared-wallet behavior remain protected; no production operation was performed.
