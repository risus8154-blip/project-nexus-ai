# NEXUS Web3 Game Discovery and 24×7 Readiness

## Current production state (2026-12-03)
- Supabase Edge Function `nexus-game-discovery` is deployed as version 1 and ACTIVE with platform JWT verification enabled.
- Version 1 accepts an authenticated user session and scans three fixed public Google News RSS queries on demand.
- The website calls discovery when the Games Center opens or the user presses its scan button.
- There is no production game-discovery Cron job yet and no global persistence table yet.
- The dashboard's watchlist and reviewed-lead state remain browser-local on production until the draft PR and schema are released.
- No gameplay automation, game-account registration, reward claims, anti-cheat bypass or wallet signing is active.

## Feature-branch next version
The current PR branch contains a proposed version 2 of the discovery function:
- Uses Supabase's `withSupabase({ auth: ["user", "secret"] })` to validate either a signed-in user or the existing Vault-backed server-to-server secret.
- The proposed deployment must set platform `verify_jwt=false` so the wrapper can validate the scheduled secret-key path; user JWTs are still validated by the wrapper.
- Preserves user-scoped manual scan rate-limiting (5-minute cooldown).
- Supports a scheduled service caller without exposing a secret in the website.
- Handles browser CORS preflight before auth middleware and attaches CORS headers to JSON responses, matching the current Supabase browser-invocation guidance.
- Stores only public news leads, with source URL, headline, snippet, publisher, publication time, observation time, candidate stage and evidence terms.
- New records start as `unverified`. On repeat scans only `last_seen_at` is refreshed so a news headline cannot overwrite manually enriched/verified fields.
- Persists scan run metadata for monitoring.
- Returns cached saved leads to signed-in users after the cooldown.

## Draft database and Cron SQL
`supabase/changes/nexus-game-discovery-schema-and-cron.draft.sql` is a review artifact, not a migration and not applied. It proposes:
1. `nexus_game_discoveries`: shared public discovery records; authenticated users can read, only service role can write.
2. `nexus_game_discovery_runs`: server-only run health and source result records.
3. `nexus_user_game_watchlist`: user-owned game trackers and progression notes with owner-based RLS.
4. A six-hour Cron invocation using the existing Vault entries `nexus_project_url` and `nexus_ingest_secret`.

The schema SQL has not been applied. It is not part of the recovered migration ledger and has not been tested against an isolated Supabase branch. A disposable PostgreSQL 17 CI harness now applies the draft SQL and tests RLS ownership, anonymous/authenticated/service-role grants, discovery de-duplication and Cron registration. This checks PostgreSQL DDL/RLS behavior, but does not test live Supabase Auth, Data API settings or platform Cron; it does not replace isolated Supabase branch validation. The repository's broader historical migration ledger remains partial. Do not apply it to production until the complete schema history is reconciled and the SQL is tested on an isolated branch or equivalent database.

## Zero-Supabase-charge validation route
The default validation path is the existing GitHub Actions workflow using a disposable PostgreSQL 17 service container:
- Bootstraps only test-local `auth`, `vault` and `cron` support objects with fake credentials.
- Applies the draft schema and Cron SQL only to that disposable database.
- Verifies ownership-based watchlist RLS, cross-user insert/update prevention, grants, service-role-only discovery-run access, discovery URL de-duplication and Cron registration.
- Destroys the temporary container at the end of the job. It does not connect to the hosted Supabase project, create a Supabase branch, read project secrets, or alter production.
- Latest successful test run: https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47074277475

This is the preferred no-Supabase-branch-cost path and already validates the migration's PostgreSQL and RLS behavior. It does not fully emulate Supabase Auth token validation, PostgREST API exposure, or the managed Cron/Edge Function scheduler.

Optional deeper platform-compatible tests can run against a Supabase CLI local stack; Supabase documents local development as free and not consuming hosted project quota:
https://supabase.com/docs/guides/local-development
That option still needs a compute runner. For this private GitHub repository, GitHub Actions minutes draw from the repository owner's plan allowance; usage beyond the included allowance can be billed:
https://docs.github.com/en/actions/concepts/billing-and-usage
Do not create a paid Supabase development branch unless a future test genuinely requires the managed platform itself and the cost has been separately approved.

## Frontend cloud sync
The feature branch adds a **Sync to account** button. It pushes the signed-in user's game tracker rows to `nexus_user_game_watchlist` and reloads the account's RLS-scoped rows. If the draft tables do not exist, it reports that cloud sync is not deployed and keeps the local browser list intact. Cloud sync is not operational until the SQL schema is reviewed and deployed.

## Scheduler design
The proposed job runs at UTC 01:17, 07:17, 13:17 and 19:17. It calls the function with the already-existing Vault-managed ingest key in the `apikey` header. Supabase's `withSupabase` wrapper validates the `secret` auth mode, while signed-in browser sessions use the `user` mode. See:
- https://supabase.com/docs/guides/functions/auth
- https://supabase.com/docs/guides/functions/schedule-functions
- https://supabase.com/docs/guides/cron

The scheduled job is not active until the draft SQL is reviewed, tested and explicitly applied. The current deployed v1 function remains user-authenticated with `verify_jwt=true`; the dual-mode v2 is source-only in PR #50.

## Candidate stage semantics
- `prereg_candidate`: headline/snippet contains registration language.
- `upcoming_candidate`: headline/snippet suggests a future launch.
- `live_beta_candidate`: headline/snippet mentions testnet, alpha, beta or live access.
- `news`: relevant gaming news without a reliable stage signal.

These are keyword-based candidates only, not confirmed game status. A publication date is not treated as a game launch date. The dashboard must direct users to verify status, dates, eligibility and reward terms on official game websites.

## Safe game agent capability model
Each future game connector must be classified:
- Discovery-only: public metadata and announcements.
- Read-only: publisher-approved progress, balance and profile reads.
- Official action API: documented publisher-permitted actions.
- Manual-only: games with no permitted automation interface.

No anti-cheat, CAPTCHA, identity, region or rate-limit evasion is allowed. Do not mass-create accounts or fabricate engagement. Wallet use must be least-privilege and separate from game login. Seed phrases and private keys are never collected or stored. All on-chain writes, claims, approvals, bridges, transfers and paid actions require a human-reviewed transaction preview and explicit confirmation.

## Next validations
1. Run backend Deno tests and type-check the dual-auth function.
2. Keep using the disposable PostgreSQL CI path for routine schema/RLS validation; optional Supabase CLI local-stack tests can be added when managed Auth/PostgREST behavior must be exercised.
3. Test authenticated user reads, service-key scheduled call, RLS ownership, duplicate scan idempotency and last_seen-only updates.
4. Only then consider production database deployment and activate the six-hour schedule.
5. Verify frontend cloud sync against the deployed RLS tables.
6. Add permitted official game API adapters and their own test/permission matrices; no game automation agent is active yet.
