# NOVARA Farming — clean main integration

Status: extraction branch initialized from `main`; application code is not yet ported.

## Why this branch is intentionally clean

The existing Farming work is spread across stacked feature branches. PR #165 is based on another feature branch and reports a non-mergeable state; PR #167 also diverges from main. Copying either branch wholesale would import unrelated history and could replay retired multiplayer or wallet changes.

This branch starts at the current `main` commit and is the controlled destination for a reviewed, file-by-file extraction.

## Source-of-truth and safety rules

- Preserve the existing NOVARA Mining and wallet implementation.
- Do not reintroduce Ludo or fingerprinting.
- NOVARA is the only in-game currency.
- Seed prices are fixed; XP levels gate catalogue unlocks, not price multipliers.
- Keep economy rewards and land pricing inactive until a complete input-cost/issuance model proves non-negative daily net earnings and the requested 45-day land recovery.
- Do not activate or advertise the $100,000 championship payout as funded/guaranteed without funding, custody, eligibility, and payout evidence.
- Never rewrite applied migration history. New database changes must be forward-only and dependency-reviewed.
- No shared Staging or Production database writes, merges to main, or Production deployments are part of this branch initialization.

## Extraction sequence

### A. Frontend and assets
- [ ] Inventory Farming entry points, package dependencies, build tooling, static assets, and runtime configuration from the source branch.
- [ ] Identify all imports that point outside the Farming subtree; classify each as reusable main code, a required Farming dependency, or an obsolete feature.
- [ ] Port the smallest coherent React/TypeScript/Phaser slice.
- [ ] Add a reproducible build and browser smoke workflow.
- [ ] Verify mobile Telegram WebApp sizing, asset loading, and auth/session boundary without changing production bot behavior.

### B. Backend and migrations
- [ ] Build a dependency graph for every Farming migration and referenced table/function/type/role.
- [ ] Compare required objects against the current main/Staging schema without applying changes.
- [ ] Exclude all retired Ludo objects; retain only the already-approved neutral wallet adjustment contract where required.
- [ ] Create a disposable PostgreSQL replay harness for the exact proposed migration set.
- [ ] Verify RLS, grants, SECURITY DEFINER search_path, rate limits, idempotency, and server-authoritative game state.

### C. Game systems and tests
- [ ] Plot lifecycle and crop growth.
- [ ] Inventory and item durability.
- [ ] Seed unlocks with immutable prices.
- [ ] Delivery/task progression and reward tiers.
- [ ] Market and player-to-player trade.
- [ ] XP and land upgrade gates.
- [ ] Fishing/cooking and other optional loops only after core systems pass.
- [ ] Mining/wallet regression tests prove no balance or earning-path regressions.

### D. Release gates
- [ ] Full repository policy, unit, security, and dependency checks pass on this branch.
- [ ] Browser smoke tests pass on desktop and mobile viewport profiles.
- [ ] Disposable database migration replay passes from an empty database.
- [ ] Economy audit proves input costs, reward issuance, sale caps, and 45-day recovery together.
- [ ] Visual quality is assessed from an actual running build; no unsupported percentage claim.
- [ ] Championship funding and payout readiness are independently evidenced.
- [ ] Explicit approval is obtained before any merge, shared Staging migration, or Production deployment.

## Current verified starting point

- Base: current `main`.
- Branch: `integration/novara-farming-clean-main`.
- This commit adds only this extraction plan; no Farming runtime code or database migration has been copied yet.
