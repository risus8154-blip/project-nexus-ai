# NOVARA Farming Frontend Extraction and API Boundary — 2026-12-16

## Frontend extraction
The isolated `apps/farming/` source tree (72 tracked files, including source, original assets, maps, tests, and documentation) has been copied by Git blob identity from the Farming source branch to `integration/novara-farming-clean-main`. No existing root Worker, Mining, wallet, or production configuration file was replaced.

The app declares its own React 19, Phaser 3, TypeScript, Vite, and Vitest dependencies in `apps/farming/package.json`. It has no committed package lockfile, so the first CI workflow currently performs a no-lock dependency install. A lockfile should be generated and reviewed before production release.

## API contract comparison
The frontend API client references these app/session routes:
- Core identity: `/api/session`, `/api/me`, `/api/profile`
- Championship: `/api/championship/eligibility`
- Farming: `/api/farming/action`, `/api/farming/animals`, `/api/farming/chore/claim`, `/api/farming/cook`, `/api/farming/daily-reward/claim`, `/api/farming/delivery/claim`, `/api/farming/fishing`, `/api/farming/fruit-action`, `/api/farming/market`, `/api/farming/sell`, `/api/farming/state`, `/api/farming/upgrade`, `/api/farming/workshop`.

The current-main Worker contains the shared session/profile routes, but does not contain the championship eligibility route or any of the 13 Farming route families. The source-branch Worker contains those routes, but is substantially different from current main and must not replace it wholesale.

## Safe integration sequence
1. Extract the frontend as an isolated app (done in this branch).
2. Build and run its unit tests in CI (workflow added; run result pending).
3. Extract the 13 Farming route handlers as narrow modules or patches, preserving current-main session, mining, wallet, security middleware, and health behavior.
4. Add Worker integration tests for every route and authorization/idempotency boundary.
5. Review all 44 Farming migration files against current-main schema and replay only a dependency-ordered additive set on disposable PostgreSQL 17.
6. Only after CI and disposable DB tests pass, consider shared Staging with explicit approval.

## Current status
- Frontend source extraction: committed to the integration branch.
- Frontend build/test: not yet verified; workflow has just been added.
- Worker route integration: pending.
- SQL replay: pending; no DB was modified.
- Production deploy / merge: not performed.
