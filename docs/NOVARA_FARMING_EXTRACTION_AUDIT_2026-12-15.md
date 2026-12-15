# NOVARA Farming extraction audit — 2026-12-15

## Verified repository state

- Target integration branch: `integration/novara-farming-clean-main`.
- Target PR: #178, open Draft, based on `main`; its branch is one commit ahead of `main`, zero behind, and GitHub reports it mergeable.
- PR #178 currently contains only the clean-main extraction plan. It does not yet contain Farming runtime code.
- PR #165 is open Draft, based on `feature/novara-land-upgrade-economy`, head `feature/novara-farming-quality-integrations`, and GitHub reports it non-mergeable.
- The Farming quality branch is 1,148 commits ahead and 15 behind `main`; it must not be merged or retargeted wholesale.
- PR #162 (prototype) is also divergent from `main` (78 ahead / 15 behind). PR #167 (auth/wallet contract work) is divergent (33 ahead / 10 behind). Neither is a safe whole-branch merge.

## Source inventory (quality branch)

- 72 tracked files under `apps/farming/` (React + TypeScript + Phaser 3 app, maps, assets, docs and browser smoke script).
- 44 Farming SQL migration files under `supabase/changes/`.
- 33 Farming/championship test files under `tests/`.
- 13 Farming Worker route families are present in the source Worker: state, action, market, upgrade, delivery, chore, daily reward, sell, fruit action, workshop, animals, cooking and fishing.
- The current `main` Worker has no `/api/farming/` route family. The source Worker is 1,028 lines versus 681 lines on `main`; replacing it wholesale would overwrite unrelated current Worker changes and is unsafe without a function-by-function extraction.

## Required extraction boundaries

1. Port the frontend in coherent dependency groups only after identifying every imported Worker contract and runtime dependency.
2. Extract Worker route handlers as narrowly scoped patches against the current `main` Worker; do not replace the file wholesale.
3. Do not copy the 44 migration files as a single replay chain. The source documentation explicitly says historical migration replay is not certified; construct a dependency-ordered additive migration set against the current `main` schema and verify it on disposable PostgreSQL 17.
4. Preserve the current Mining, Telegram authentication, NOVARA wallet and token-ledger behavior. No second login, no client-authoritative balances, no Ludo, no fingerprinting.
5. Keep fixed seed prices invariant; XP gates unlocks only. Keep daily NOVARA rewards and land prices disabled until the complete economy model verifies the requested 45-day land recovery.
6. Do not represent the $100,000 championship as funded or guaranteed without independently verified funding, custody, eligibility and payout evidence.

## Verification gaps

- No clean-main Farming runtime extraction has been committed yet.
- No current-main disposable PostgreSQL migration replay has been completed for an extracted migration set.
- No end-to-end Worker/Farming API tests have run against the current `main` Worker because the Farming routes are absent there.
- The source branch contains a browser smoke workflow and tests, but those do not establish that the clean-main integration works.
- No 500,000-concurrent-user load test has been run. A local mock/load-harness smoke is not equivalent to production-scale capacity evidence.
- No new commits, database writes, merges, or deployments were made to shared Staging or Production as part of this audit.

## Safe next sequence

- PR 0: main-based auth/session/wallet contract tests and narrow Worker boundary, without schema changes.
- PR 1: additive Farming schema foundation, derived from the current `main` schema and tested on disposable PostgreSQL 17.
- PR 2: Farming frontend + narrow Worker route integration + desktop/mobile browser tests.
- PR 3+: progression/economy, inventory, market, animals, fishing/cooking, championship, each behind its own SQL and security gates.
- Keep all work on clean-main integration branches and PRs. Main merge, shared Staging writes and Production deployment remain separate approval gates.
