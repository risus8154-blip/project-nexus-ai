# NOVARA Farming main-branch extraction plan

**Status:** source/dependency audit complete; no extraction PR opened by this document.
**Audit date:** 2026-12-15 (reconciled after PR #176 Staging rollout)
**Source branch:** `feature/novara-farming-quality-integrations`
**Target base:** `main`

## Why the current integration PR cannot be retargeted or cherry-picked wholesale

- PR #165 is based on `feature/novara-land-upgrade-economy`, not `main`.
- The PR currently records a divergent history: 853 commits ahead and 22 behind its feature base, with 165 changed files; GitHub reports `mergeable=false`. These counts are a reason to extract reviewed dependency-sized PRs from `main`, not retarget or merge the stack wholesale.
- `main` has no `apps/` directory and no Farming frontend. Its `supabase/changes/` contains the existing NOVARA core/mining/referral and Ludo history, but not the Farming schema/application integration.
- The Farming application is a separate Vite/React/TypeScript package using Phaser 3, with its own build and test commands. It depends on the Worker session contract and the existing NOVARA wallet.
- The feature branch includes 68 historical SQL files, while the Staging migration history has 72 rows/70 distinct names. Several source names are missing or differ from the history. The tracked SQL chain is not certified for clean replay.

Therefore, do not retarget PR #165, merge it wholesale, or cherry-pick only its latest commits. A small cherry-pick would omit required Farming foundations and create an incomplete build/migration set.

## Safe extraction sequence

### PR 0 — Contract and integration boundary (documentation/tests only)
- Record the existing `main` Worker session, Telegram identity, player, wallet and token-ledger contracts.
- Add contract tests proving Farming uses the existing verified Telegram session and aggregate NOVARA balance.
- No schema changes, no production deploy, no shared Staging writes.
- Exit: tests pass on a branch created from current `main`; Mining/wallet regression suite remains green.

### PR 1 — Additive Farming foundation
- Build a reviewed, additive Farming foundation migration against the exact current `main` schema; do not use the Staging-wide schema snapshot as a migration.
- Include only Farming-owned tables, constraints, indexes, RLS policies, service-role RPCs and explicit grants.
- Preserve existing core player identity, Telegram binding, NOVARA ledger and wallet RPCs; do not recreate or replace them.
- Convert any required function patches into complete, reviewed definitions with explicit precondition checks.
- Keep the migration idempotency/rollback story explicit; validate on disposable PostgreSQL 17 first.
- Exit: clean disposable restore + migration succeeds, every Farming table has RLS, every SECURITY DEFINER function has empty search_path, and anon/authenticated cannot execute privileged RPCs.

### PR 2 — Farming client and Worker integration
- Add `apps/farming` and its lockfile/build configuration.
- Integrate through the existing Worker `/api/session` signed Telegram identity; no second login.
- Serve under `/farming/` and preserve the Mine home/back navigation.
- Connect state/actions to the existing server-authoritative Farming RPCs and aggregate NOVARA balance.
- Keep local practice explicitly reward-free; no client-authoritative token awards.
- Exit: desktop/mobile browser smoke, frontend tests, Worker tests, Mine navigation and wallet regression tests pass.

### PR 3 — Core progression and economy
- Add XP/land progression, crop catalogue/unlocks, planting/watering/harvesting, delivery/chore progression and economy guards as one dependency-ordered set.
- Keep seed prices fixed by crop; levels unlock crops rather than changing their prices.
- Land upgrades require the destination XP level and an active versioned price configuration; retain the 45-day recovery formula.
- Keep daily token rewards, sale caps and land prices inactive until reviewed configuration is explicitly approved.
- Exit: deterministic economy tests and disposable database integration tests pass; no unconfigured payout path is enabled.

### PR 4 — Animals, gathering, crafting and Fruit Patch
- Add these systems only after the Farming core and inventory/action infrastructure are in place.
- Group schema and complete RPC definitions by dependency; avoid patch migrations that depend on exact function text unless their preconditions are tested.
- Exit: per-system tests, replay/idempotency checks, RLS/grant checks and economy ledger reconciliation pass.

### PR 5 — Market and player trading
- Add player listings, buy/cancel settlement, sale caps and ledger classification after the core wallet/inventory contract is merged.
- Test two buyers racing for one listing and verify exactly one debit, credit, inventory grant and trade.
- P2P transfers must not mint NOVARA; all settlements must reconcile to the existing token economy.
- Exit: multi-session database tests and explicit pool/ledger reconciliation pass.

### PR 6 — Fishing and Cooking
- Fishing requires server-owned cast windows, bait/durability accounting, server-selected catches, replay protection and service-role-only award RPCs.
- Cooking requires server-validated recipes, ingredient consumption, output grant and replay protection.
- Keep reward-free local practice separate from server-authoritative token/inventory actions.
- Exit: rollback-only and multi-session tests pass against a disposable database; Staging testing is separately approved.

### PR 7 — Championship and eligibility
- Keep IP eligibility and first-completion/late-eligibility logic separate from ordinary progression and prize-pool funding.
- Do not advertise or encode a guaranteed cash payout until funding, eligibility, legal terms and settlement are independently verified.
- Exit: duplicate-IP, late-eligibility, race and prize-accounting tests pass; public claims are reviewed.

### Ludo retirement — completed separately
- PR #176 has already been merged to `main` and its approved forward-only cleanup migration was applied to shared Staging.
- Staging migration `20261215034429 / novara_remove_retired_multiplayer_objects` created the neutral wallet-adjustment ledger, preserved the wallet-adjustment RPC, and removed retired Ludo objects. Catalog/privilege checks and Staging E2E passed.
- The current Farming extraction must preserve that merged cleanup and must not reintroduce Ludo code or migrations. Historical migration provenance remains in Git history; do not rewrite remote migration history.

## Required evidence for every PR

1. PR base is current `main`; no hidden dependency on the divergent feature branch.
2. Exact changed-file list and dependency rationale are recorded.
3. Node/TypeScript build, unit tests, Worker tests and security checks pass.
4. SQL is restored and tested on disposable PostgreSQL 17; no live database is used as a test fixture.
5. RLS, function owner, SECURITY DEFINER, empty search_path and EXECUTE privileges are verified from catalogs.
6. Idempotency, transaction rollback, concurrent duplicate actions and ledger reconciliation are tested.
7. Mining, Telegram auth and wallet regression tests pass.
8. No merge, production migration or deployment occurs without separate explicit approval.

## Current stop conditions

- The Staging-derived canonical schema snapshot is a reproducible clean-install reference, not an incremental migration and not a replacement for the current `main` schema.
- The historical `supabase/changes/` set is not an approved replay sequence. Preserve it as history; reconcile missing migration provenance separately.
- No Staging/Production writes or high-load tests are authorized by this plan.
- PR #165 stays Draft and unmerged until the independently based PR sequence is ready.
