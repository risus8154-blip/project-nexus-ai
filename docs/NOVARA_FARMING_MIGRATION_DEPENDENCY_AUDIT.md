# NOVARA Farming migration dependency audit

**Status:** static source audit complete; executable migration order is not certified. Ludo retirement is already merged to main and applied to shared Staging; see the reconciled section below.

**Scope:** 68 SQL files under `supabase/changes/` on `feature/novara-farming-quality-integrations`. The read-only inventory command is:

```bash
npm run audit:novara-migrations
```

The inventory identifies explicit table/function DDL, references, function-body patching through `pg_get_functiondef`, dynamic SQL, and selected security markers. It is a static scanner, not a PostgreSQL parser or dependency solver. A reference to a function does not prove that the referenced function is absent at that point in a migration.

## Live Staging migration-history cross-check

A fresh read-only Staging migration-history query on 2026-12-15 reported **72 applied migration-history rows representing 70 distinct names**. The latest recorded version is `20261215001056` (the retired multiplayer cleanup). Duplicate names remain `novara_telegram_audit_events` (2 rows) and `novara_farming_animals` (2 rows). This is not a one-to-one mirror of the **61 tracked SQL files** in the repository: Staging history includes duplicate migration names and entries whose names do not exactly match the current tracked filenames (for example, a safe hourly-mining variant, crop-unlock-level entry, and hardened retired multiplayer game timeout entry (now retired)). That divergence is another reason not to infer a replay order from the repository filenames alone.

The historical Staging schema export/restore audit passed on run [49342643490](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49342643490). Its artifact is historical evidence, not a current migration baseline.

## Findings that block blind clean-install replay

1. `novara_core_schema_preview.sql` is only a partial core schema: it creates the player, Telegram binding, points ledger, and challenge tables. It is not a complete NOVARA/Mine or Farming base schema.
2. `novara_telegram_account_only.sql` overlaps core identity functions and is not, by itself, a complete replacement baseline.
3. `20261212_novara_hourly_mining_referrals_supply.sql` expects the core player and Telegram binding model and establishes the token ledger/game-economy/referral structures used by later migrations.
4. `20261213_novara_farming_token_economy.sql` is the Farming foundation. It expects the player/Telegram binding and NOVARA token-ledger foundation, then creates the farm, plots, seeds, inventory, farm token ledger, action log, and market tables plus base RPCs.
5. Many later files replace or patch existing function bodies. Some use `pg_get_functiondef` and dynamic SQL; their applicability depends on the exact function text and the version installed before the patch. Filename timestamps alone are not a safe replay order.
6. Forward repairs such as `20261214_novara_farming_progression_xp_status_forward_fix.sql` and `20261214_novara_farming_restore_20_year_xp_curve.sql` assume the relevant progression functions already exist. They are not standalone bootstrap migrations.

## Retired multiplayer cleanup

The active migration chain no longer includes the retired game's implementation migrations. The forward-only migration `20261215_remove_retired_multiplayer_objects.sql` was merged through PR #176 and applied to shared Staging as migration `20261215034429 / novara_remove_retired_multiplayer_objects`. It created the neutral `novara_wallet_balance_adjustments` ledger, replaced the Farming wallet-adjustment reader to include neutral adjustments, and removed retired-game functions, tables, sequences, and types. Staging had no old Ludo wallet ledger rows to transfer; the neutral ledger therefore began empty and no player balance changed. Catalog and privilege checks plus Staging E2E passed. Existing remote migration-history rows remain immutable provenance. Mining and Farming wallet accounting remain unchanged.\n\n## Telegram Mini App and wallet integration

- The Mine home page contains the `/farming/` launch link.
- Farming's Vite base path is `/farming/` and its production output is the repository-root `farming/` directory.
- Wrangler's static asset binding serves files from the repository root; unmatched non-API Worker requests fall through to the asset binding.
- The Production deployment workflow builds `apps/farming` before deploying the Worker, so the Farming bundle is included in a normal approved Production build.
- Farming automatically verifies Telegram `initData` through the same Worker `/api/session` endpoint and uses the same server-verified Telegram player ID. It does not create a second Telegram account or require a separate password/login.
- Mining and Farming present one aggregate NOVARA balance. Mining's `/api/me` response adds `novara_farm_wallet_adjustment` to the core `novara_token_ledger` balance. Farming's state and spend checks use the same sum. Accounting remains separated by purpose: Mining entries are in `novara_token_ledger`; Farming adjustments are in `novara_farm_token_ledger`. This is one player-facing wallet balance, not one physical ledger table.

## Dependency clusters identified

These are verified source-level prerequisites and sequencing constraints, **not** an approved executable migration order.

| Cluster | Source-level dependency |
|---|---|
| Core identity and token economy | Core player + Telegram binding schema precedes hourly mining/referral/token-economy setup. Adult profile/referral changes depend on the player and referral/token tables. |
| Farming base | `20261213_novara_farming_token_economy.sql` precedes Farming extensions that use `novara_farms`, plots, inventory, seeds, `novara_farm_token_ledger`, `novara_farm_actions`, and base farm RPCs. |
| XP and progression | XP/land progression depends on the Farming base. Daily XP cap creates the daily XP accounting and award function; delivery/chore claims use the XP award and level helpers. |
| Crop catalogue and seasons | Expanded catalogue, crop timing, and seasonal-calendar patches target the existing field-action/state functions. Season-aware delivery and delivery seed-budget patches require the season helpers and daily-board functions. |
| Fruit Patch | Fruit-plot schema/action is an extension of the Farming base. Fruit timing configuration and guard-order patches require the fruit action and timing configuration to exist. |
| Market and shop sales | Market hardening/cancel, fish-market, fixed-sale, sale-ledger-classification, and sale-cap guards modify existing market/sale RPCs and therefore depend on the relevant earlier definitions. |
| Animals | Animal tables/actions depend on Farming core. Breeding/barn structures depend on animal tables. Animal-care/building functions refer to barn/building structures. Chicken-feed and health patches modify the existing animal action/state functions. |
| Gathering and crafting | Tool/daily-gathering tables and workshop RPC depend on Farming inventory, farm identity, XP helpers, and market/action infrastructure. Later XP-award fixes patch the workshop function. |
| Fishing and cooking | Fishing tables/RPCs and cooking action tables depend on the Farming core, inventory, token ledger, and relevant progression helpers. Fish-market changes also patch the market function. |
| Rate limiting | Field-action rate-limit table and patch require `novara_farms` and the existing `novara_farm_action` function. |
| Land reward schedules | Reward-schedule linkage expects the land-economy configuration and progression functions. Schedule indexes and verification gates depend on the schedule/config tables. Daily reward claims require the claim schema before the claim RPC. |
| Final repair/performance | Forward progression/Xp repairs and FK performance indexes depend on their target functions/tables being present. |

## Fishing and Cooking idempotency hardening (2026-12-15)

A source review found that per-player advisory locks alone do not serialize the same globally unique action UUID when two different players submit it concurrently. Both Fishing and Cooking now take a second transaction-scoped advisory lock derived from the action UUID before checking/inserting the action record. This makes cross-player reuse deterministic: the second transaction sees the first action row and returns `action_id_conflict` rather than racing into a primary-key violation. Static regression assertions cover both locks. This is source-level hardening; actual concurrent PostgreSQL execution and rollback behavior still require disposable-database E2E tests.

## Security review points for the eventual baseline

- The current Staging schema audit found all 39 public tables had RLS enabled; the schema-only snapshot preserved ACLs and restored into disposable PostgreSQL 17 with the runtime seed file.
- Farming RPCs are designed around server-side `SECURITY DEFINER` functions, empty search paths, and explicit role grants/revokes. Those properties must be re-verified after any baseline generation.
- Do not infer that a migration is secure merely because the static inventory detects an RLS or grant marker. Verify every table policy, function owner, `SECURITY DEFINER`, `search_path`, and EXECUTE privilege on the restored database.
- The field-action limiter migration patches `novara_farm_action`; the actual Staging RPC test previously verified same-action UUID replay and sequential limit guards. The separate concurrency harness is a test-only imitation, not proof of full production concurrency or 500k-user capacity.

## Restore evidence and limits

- Staging-derived schema-only snapshot + runtime seeds restored successfully into disposable PostgreSQL 17 in the prior schema-audit run. The schema-audit workflow now retains future schema-only artifacts for up to 90 days.
- Runtime seeds keep the 10B supply / 3B game pool, six inactive fruit timing rows, and intentionally empty daily reward, sale-cap, and land-economy activation tables.
- The successful snapshot restore is **not** a successful replay of all 68 historical SQL change files.
- No historical migration was replayed against Staging or Production. The earlier game-object retirement was applied to Staging; the new balance-reconciliation cleanup migration has not been executed. Production remains untouched.

## Safe next step

Build a canonical, versioned baseline from a reviewed Staging schema snapshot plus explicit runtime seeds, then validate it on a disposable PostgreSQL 17 database. Preserve the historical `supabase/changes/` files as history. Only after the baseline is reproducible should a separate, reviewed incremental migration chain be prepared. Do not apply a generated baseline to the live Staging or Production databases as a shortcut.


## Latest verification snapshot (read-only, 2026-12-15)

- Latest branch commit `7cd64adaa0760f3203a0c478ba8d2a639a7880cc`: Farming Prototype CI passed all steps, including unit tests, repository security/farming regression checks, browser build and desktop/mobile Playwright smoke tests (run [49427044130](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427044130)).
- The independent-session PostgreSQL concurrency harness passed (run [49427044031](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427044031)). Its disposable live-Staging step was skipped because this run was a pull-request event; prior dedicated live-Staging RPC runs remain the evidence for the tested same-key and quota-boundary races.
- Fresh Staging catalog inspection after retired multiplayer game retirement: 39 public tables, all 39 with RLS enabled; 37 public SECURITY DEFINER functions, all 37 with an empty search_path; none executable by anon or authenticated; zero remaining retired multiplayer game relations/functions.
- No Production migration or deployment was performed. PR #165 remains Draft and unmerged.


## Latest clean-bootstrap and browser verification (2026-12-15)

- Canonical Schema Baseline run [49427792593](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427792593) passed all steps: Staging-only schema/ACL export, schema-only and Farming guard checks, disposable PostgreSQL 17 restore, runtime-seed validation, artifact upload, and feature-branch commit. The clean-restore test's explicit assertion for absence of all `retired multiplayer object namespace` relations/functions passed.
- Farming Prototype CI run [49427820148](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427820148) passed tests, security/regression checks, browser build, preview startup, desktop/mobile Playwright screenshots, and artifact upload.
- Staging Schema Export Audit [49427792749](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427792749) and PostgreSQL Concurrency Harness [49427820117](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427820117) also passed. The latter's disposable live-Staging RPC step was skipped for the pull-request event; it is not a fresh live-Staging write verification.
- The successful canonical snapshot restore still does **not** certify historical `supabase/changes/` replay. The unrecovered `novara_hourly_mining_referrals_supply_safe` source and the daily-token-reward claim migration-history provenance gap remain open; preserve deployed Staging definitions and do not blindly replay the base migration or reapply the claim RPC file.
- No Production database migration or deployment occurred; PR #165 remains Draft and unmerged.


## Migration provenance recovery follow-up (2026-12-15)

A repository-wide branch-tree inspection found that the **base** hourly mining/referral migration is present at `supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql` (blob `64d85e4cef9298705b4c439a27c9ada4e7e68bd5`). It defines the initial six-level referral model, 1-NOVARA mining ledger event, 3B game-pool reservation model, and the initial bind/stats/mining RPCs. This base source is therefore recoverable and should not be described as missing.

The unresolved history item is specifically the separately recorded Staging migration variant `novara_hourly_mining_referrals_supply_safe`: no matching source file was found in the inspected repository branch trees. The deployed bind/mining RPCs contain safety hardening beyond the tracked base source (including referral-graph serialization/cycle/depth guards and pool-reservation protections). Preserve the deployed Staging definitions; do not replay the base migration over them as a substitute for the missing safe forward patch.

The daily reward claim SQL source is also present at `supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql` (blob `cd146ab276ae3ae8490091974e83624e4aa3104c`). The remaining issue is migration-history provenance only: the deployed claim RPC body matches the tracked source after normalization, but Staging history has no matching row for that filename. Do not reapply the SQL merely to create a history record.

This source-recovery pass used repository branch trees and file contents; it did not execute SQL or write to Staging/Production.

## Fresh live Staging Farming economy check (read-only, 2026-12-15)

The connected NOVARA-STAGING project was confirmed `ACTIVE_HEALTHY` on PostgreSQL 17. A read-only catalog/configuration check returned:

- Daily reward schedule rows: **0**; currently active schedules: **0**.
- Land-economy configuration rows: **0**; active land configurations: **0**.
- Daily sale-cap configuration rows: **0**; active sale caps: **0**.
- XP daily accounting rows: **0** at audit time (this is a table-row count, not evidence about future player XP activity).

The live `novara_farm_action` definition uses the shared `novara_farm_award_xp` function and references the action-rate-limit mechanism. Its deployed seed-price CASE map contains 23 fixed crop prices; the level-unlock guard is separate from that price map. This confirms that the current server-side design unlocks crops by progression without applying a level multiplier to their listed seed prices. The complete current map was inspected read-only; no price or unlock settings were changed.

The live `novara_farm_sell_crop` definition checks for an active row in `novara_farm_daily_sale_cap_config` and returns `daily_sale_cap_not_configured` when none exists. Because the configuration table is empty, shop sales remain fail-closed; this audit did not activate a cap or issue tokens. The daily token reward claim function is likewise gated by an active versioned schedule, and no schedule is active.

The above was a read-only live Staging inspection. No SQL writes, migration applications, reward activation, or Production operations occurred. These observations do not certify historical migration-chain replay or large-scale load capacity.

## Desktop/mobile screenshot inspection (2026-12-15)

The browser-smoke artifact from Farming Prototype CI run [49427820148](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427820148) was downloaded and visually inspected: desktop capture **1440 × 7,268** and Pixel 7 mobile capture **1,082 × 30,356**. The same long-form page was captured at both sizes. The farm map/pixel-art scene is prominent; crop selection, animal yard, gathering/workshop, fruit patch, fishing, skill tree, kitchen, seed stall, land expansion, delivery/chore boards, market, and harvest basket appear in a coherent responsive layout. The mobile capture stacks the modules vertically and the inspected sections show no obvious horizontal overflow or clipped primary controls.

This is a screenshot-based visual review, not a 99% quality certification or a full interaction/accessibility audit. The preview capture also shows expected not-yet-configured states (secure-server-time wait/syncing, no village requests, and inactive daily NOVARA rewards). These must not be presented as live gameplay/reward availability. The $100,000 banner is explicitly marked as a planned prize pool and says funding is not yet confirmed; it must not be advertised as a guaranteed funded payout until funding, eligibility, and payment terms are actually confirmed.

## Follow-up: Mining migration provenance and daily task XP (read-only, 2026-12-15)

### Migration-history provenance

A fresh Staging query of `supabase_migrations.schema_migrations` confirms both applied history entries:

- `20261212072826 / novara_hourly_mining_referrals_supply`
- `20261212075525 / novara_hourly_mining_referrals_supply_safe`

The tracked base SQL file `supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql` is present on the Farming integration branch. The separate `safe` history variant is not present at the expected timestamped or untimestamped `supabase/changes/` path in the checked historical/referral branches, and GitHub's path-specific commit history for the timestamped path is empty. This narrows the provenance gap but does not prove that no copy exists in every inaccessible fork or local backup. The deployed referral graph serialization migration is separately tracked as `20261212_novara_referral_graph_serialization.sql`; do not infer it is a byte-for-byte replacement for the missing `safe` migration. Keep deployed Mining/referral RPC definitions intact; do not replay the base SQL or fabricate a migration file to repair history.

### Daily task XP baseline

The deployed daily board/claim RPCs show three distinct daily chores (plant, water, harvest), each awarding 1 XP when claimed. Delivery XP is 1 for orders 1, 2, 4, 5 and 2 for orders 3 and 6. Therefore the daily chore + delivery XP baseline is level-dependent: levels 1–10 = 5 XP/day; 11–25 = 7; 26–50 = 8; 51–75 = 9; 76–100 = 11. This is a task-board baseline, not the total possible daily XP: other gameplay XP may also be awarded, subject to the shared hard cap of 25 XP/day. Daily token rewards require all three chores and the full level-based delivery count, plus an active versioned reward schedule; Staging currently has no active schedule, so completing tasks does not currently unlock a token claim.

### RPC verification boundary

The live Staging checks in this audit are catalog/configuration reads only. A write-based RPC test requires a dedicated disposable eligible test player and explicit approval to create/use/delete test state in Staging. No such write test was run, and no live player rows, inventories, XP, ledger entries, token pools, or migration history were modified.

## Corrected task XP and crop-profit ceiling model (read-only, 2026-12-15)

### XP correction

The earlier chore-plus-delivery baseline counted only XP awarded by claim RPCs and omitted XP already awarded by the underlying field action. The live field-action RPC awards 1 XP for planting, 1 XP for watering, and 1 XP for harvesting most field crops (carrot harvest awards 2 XP). The three corresponding chore-claim RPCs each award an additional 1 XP. Daily delivery claims award XP 1 for orders 1, 2, 4, 5 and XP 2 for orders 3 and 6. For a player who completes all three chores and all required deliveries, the normal field-crop baseline (non-carrot harvest) is therefore:

| Level band | Chore action + chore-claim XP | Delivery XP | Combined daily XP |
|---|---:|---:|---:|
| 1–10 (2 deliveries) | 6 | 2 | **8** |
| 11–25 (3 deliveries) | 6 | 4 | **10** |
| 26–50 (4 deliveries) | 6 | 5 | **11** |
| 51–75 (5 deliveries) | 6 | 6 | **12** |
| 76–100 (6 deliveries) | 6 | 8 | **14** |

If the chore harvest is a carrot, add 1 XP to the totals above. These are observed RPC awards before other gathering/crafting XP and remain subject to the shared 25 XP/day cap. This correction replaces the earlier 5/7/8/9/11 XP baseline in this document's prior section; no deployed function was changed.

### Crop margin and throughput ceiling (not a realized-earnings claim)

The current deployed field-action RPC requires four successful field-action calls per sold crop cycle: buy one seed, plant, water, harvest. It allows at most 10,000 successful calls per player per UTC day and enforces a 250 ms minimum interval between successful calls. The deployed seed costs, shop sale prices, and growth durations yield the following theoretical candidate under the simplifying assumptions of 16 initial plots, continuous availability, all four calls counted per crop cycle, no season restriction, unlimited player attention, and no sale/pool cap:

| Crop | Seed cost | Sale price | Net per crop | Growth seconds | Theoretical daily net ceiling across 16 plots + 10k action cap |
|---|---:|---:|---:|---:|---:|
| Rhubarb | 0.15 | 0.24 | 0.09 | 780 | **159.51 NOVARA/day** |
| Pumpkin | 0.20 | 0.40 | 0.20 | 2,340 | 118.15 NOVARA/day |
| Zucchini | 0.20 | 0.40 | 0.20 | 2,340 | 118.15 NOVARA/day |
| Potato | 0.10 | 0.14 | 0.04 | 390 | 100.00 NOVARA/day |
| Carrot | 0.50 | 0.80 | 0.30 | 4,680 | 88.62 NOVARA/day |

Rhubarb is the highest modeled candidate in this limited field-crop subset, with approximately 1,772.3 cycles/day across 16 plots (about 7,089 field-action calls/day), below the 10,000-call cap. This is only a mathematical throughput ceiling, not verified player earnings: crop seasons, real-world action timing, inventory/plot availability, chore/delivery resource consumption, active sale-cap configuration, and available game-pool balance can lower realized proceeds. Crucially, the live sale RPC currently fails closed because no active daily sale-cap configuration exists, so the currently realizable shop-sale payout is **zero** until a valid cap is configured. The model must not be used to activate the 45-day land formula.

For illustration only, applying the existing 45-day formula to the unverified rhubarb ceiling would produce 7,178 NOVARA (ceil(45 × 159.51)); this is explicitly **not** an approved land price. No economy config, sale cap, reward schedule, token balance, or live data was changed.

### Live Staging RPC test gate

The repository already contains `scripts/test-novara-staging-live-farming-rpc.sh`, which uses a reserved synthetic Telegram ID, creates a disposable player/binding/ledger fixture, exercises idempotency and quota races, then deletes the fixture in a cleanup trap. It can still leave cleanup work if interrupted or cleanup fails. No script was run against Staging in this audit. Before running it, confirm a dedicated disposable test identity and explicit approval for temporary Staging writes and cleanup; the test must be monitored through completion and cleanup verified afterward.

## Capacity architecture assessment: 1M DAU / 500k peak concurrent (2026-12-15)

**Status: planning model only. No load test at this scale has been run; this is not a capacity guarantee.**

### Current code-path observations

- The Worker routes gameplay requests to Supabase REST RPC calls using a single primary Supabase project URL. The Farming action, fruit, workshop, fishing, cooking, animal, market, sale, delivery, chore and reward handlers each call a primary RPC. Most successful action handlers then call `farmingActionResponse`; the exact number of additional database requests depends on that helper and the specific handler.
- The Worker verifies signed session tokens in the request path; it does not currently use a Durable Object for per-player serialization. Serialization and idempotency are implemented in Postgres RPCs/advisory locks.
- The Worker health endpoint issues a primary database RPC and an audit-database read in parallel on every health request. Health polling should therefore be sparse and monitored; it must not be used as a high-frequency synthetic heartbeat.
- Static assets are served through the Workers Assets binding. `/api/public-stats` is explicitly cacheable for 60 seconds with stale-while-revalidate; authenticated gameplay responses are private/no-store. The repository's current Worker configuration does not define Durable Object bindings or a multi-region database write topology.
- Current concurrency CI uses PostgreSQL 16 and a purpose-built SQL test function in a disposable schema. It proves that the test function's advisory-lock/idempotency/rate-limit pattern works under 20 independent psql sessions. It does **not** load-test the deployed NOVARA RPC implementation, Cloudflare Worker, Supabase REST API, or 500k concurrent clients. The live-Staging script is a separate push-only workflow step, not part of PR concurrency CI; it creates a synthetic fixture and cleanup can fail.

### Traffic scenarios (illustrative assumptions)

| Scenario | API calls per DAU/day | Total API calls/day | 24h average RPS | 10× burst planning RPS |
|---|---:|---:|---:|---:|
| Light | 30 | 30 million | 347 | 3,472 |
| Medium | 100 | 100 million | 1,157 | 11,574 |
| Heavy | 300 | 300 million | 3,472 | 34,722 |

Separately, if all 500,000 peak concurrent users make one API request every 60 seconds, that is about 8,333 requests/second; every 10 seconds is 50,000 requests/second. If each gameplay request results in one or more primary Postgres RPCs, the database tier must sustain that same or higher RPC rate. Actual traffic shape, action mix, response size, read/write ratio, transaction duration, retry behavior and geographic latency are currently unmeasured.

### Platform limits and cost implications

- Cloudflare Workers Free is documented at 100,000 requests/day. Even the light 30M/day scenario is 300× that allowance. Paid Workers removes the daily request cap but does not remove per-invocation CPU/memory/subrequest limits; the account's current plan and measured billable usage must be checked before launch.
- Supabase Free includes 50,000 MAU, 5 GB egress, 500 MB database per project and 200 Realtime peak connections. Free is not a viable production capacity commitment for 1M DAU / 500k peak concurrent.
- Supabase Pro currently includes 100,000 MAU, 250 GB egress, 2 million Edge Function invocations, 5 million Realtime messages and 500 Realtime peak connections. Above-quota published prices include $0.00325 per additional MAU, $0.09/GB egress, $2 per million Edge Function invocations, $2.50 per million Realtime messages and $10 per 1,000 Realtime peak connections. If 1M DAU also means 1M MAU, the MAU overage alone is approximately $2,925/month (900,000 × $0.00325), before compute, egress, storage, Realtime, backups, replicas and support. If 500k users actually hold Realtime WebSocket connections, the overage over 500 included connections would be approximately $4,995/month (499,500 / 1,000 × $10), before other costs. NOVARA currently does not appear to need Supabase Realtime for its present gameplay request/response path; do not add it just to support presence without a separate design.
- Supabase's published compute table ranges from Micro at about $10/month to 16XL at about $3,730/month per project; 16XL is 64 dedicated cores / 256 GB RAM. These are per-project compute costs, not a promise that one 16XL database can handle the target workload. Free Nano has shared CPU and 500 MB RAM. Pooler client capacity and actual Postgres connection limits vary by compute size; Micro shows 200 pooler clients and 60 database connections. Connection pooling reduces connection pressure but does not multiply database transaction throughput.
- Splitting users across multiple Supabase projects is not automatic horizontal scaling: it introduces account routing, shard ownership, cross-shard referrals/market/leaderboards, pool accounting, migrations, backups and operational complexity. Separate primary and audit projects are for workload/security isolation, not a ready-made shard cluster.

### Required architecture and test gates before claiming target capacity

1. Establish a measured workload profile from real request logs (endpoint mix, per-player requests/day, p50/p95/p99 payload sizes, DB time, transaction time, errors, retry rates and region distribution); avoid logging secrets or raw Telegram initData.
2. Add a versioned load-test harness for the **actual** Worker and deployed RPC path, starting with synthetic disposable accounts in isolated Staging. Ramp 100 → 1k → 10k → 50k → 100k virtual users, then controlled higher stages only after the previous stage meets latency/error/DB saturation gates. Include reconnect storms, duplicate action IDs, hot-player contention, pool exhaustion, failover and rate-limit tests. Do not point a load generator at production without a separate approval and traffic-safety plan.
3. Keep authoritative token balances, inventory, market trades, land upgrades, rewards and game-pool accounting transactional. Never use eventually consistent caches or client state for spendable balances. Cache only public/static/read-mostly data with explicit freshness and invalidation rules.
4. Introduce per-player write partitioning/queueing only if measurements show lock contention; any Durable Object/queue design must preserve idempotency and atomic ledger invariants and must be proven under retries and worker restarts. It is not yet implemented.
5. Evaluate read replicas for read-only projections; keep authoritative writes on a controlled primary. Consider sharding only after single-project query/transaction profiling and with explicit cross-shard ownership design. Do not create extra Supabase projects as a substitute for a shard plan.
6. Define an SLO and operational budget: p95/p99 latency, availability, max error rate, database CPU/IO/locks, pool wait, queue lag, egress, spend alerts, rollback and incident response. Obtain vendor capacity review/enterprise terms where the target exceeds published plan guarantees.

### Concurrency harness limitations and safe next step

The current CI SQL harness is intentionally a small deterministic correctness test; it uses a disposable schema and drops it on exit. Its test function duplicates the expected algorithm rather than importing the production function definition, so drift between test and production remains possible. CI service is PostgreSQL 16, while the canonical schema restore uses PostgreSQL 17. The live-Staging script exercises real RPCs but writes a synthetic player, binding, seed ledger and rate-limit rows, then deletes them in an EXIT trap; it can leave residue if the process is forcibly terminated or cleanup fails. No Staging writes or load tests were performed for this capacity assessment.

**Conclusion:** NOVARA's current Free-tier footprint and present single-primary-RPC architecture have not been demonstrated to support 1M DAU / 500k peak concurrent. The target requires paid infrastructure, measured load tests, database/query optimization and likely a staged scale-out design. Do not advertise this target as supported until those gates pass.

## Latest source and CI audit update (2026-12-15, 15:51 IST)
- Added `tests/novara-farming-cooking-migration.test.mjs` to statically assert the Cooking RPC's supported recipe/quantity allow-list, active adult Telegram binding, per-player serialization, action-id replay guard, lock-before-consume ingredient validation, inventory-only output, and service-role-only execution. This is a source-contract test, not a substitute for PostgreSQL execution; the new commit's CI run has not yet been returned by GitHub.


- Feature-branch commit `d7d86d8c03f12895fc79a6404e44243359a694fd` passed the latest Farming Prototype CI run [49474200226](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49474200226), including tests, security/regression checks, browser build, desktop/mobile Playwright smoke and screenshot artifact upload.
- A fresh GitHub compare reports PR #165's feature branch as 860 commits ahead / 22 behind its current feature base. Compared with `main`, the branch is 1,113 commits ahead / 15 behind and the compare reports divergence. These histories are not safe to merge, retarget or rebase wholesale; keep PR #165 Draft and use the dependency-sized extraction sequence above.
- Source review of the Fishing and Cooking SQL confirms service-role-only SECURITY DEFINER RPCs with empty search paths, adult/active Telegram-bound player checks, per-player advisory locking, inventory validation and action-id replay records. Fishing catch selection and timing are database-owned; Cooking ingredient deduction and output grants are transactional.
- These are static source findings, not executable database evidence. Fishing/Cooking RPCs, rollback behavior, cross-session duplicate-action races, and ledger reconciliation still require disposable PostgreSQL integration tests before any shared Staging test is considered.
- No shared Staging or Production database write, migration, deploy, or high-load test was performed in this audit. Mining and wallet code were not intentionally changed by this documentation update.

## PostgreSQL 17 disposable migration replay (2026-12-15)
- Added `scripts/test-novara-farming-feature-migrations.sh` and a second job in `.github/workflows/novara-farming-prototype.yml`. The job restores the schema-only baseline into an ephemeral PostgreSQL 17 service container, applies Cooking, Fishing and Fish Market SQL, then verifies SECURITY DEFINER/empty search_path, service-role-only RPC grants, RLS on action tables, fish inventory/market allow-lists, the fishing ledger event type, and global action-key advisory locking.
- The Fish Market allow-list migration now safely no-ops when the exact expanded allow-list is already present in a newer restored schema snapshot; it still fails closed if neither the expected old nor new allow-list is found.
- The first disposable replay exposed a test-harness assertion that queried the wrong ledger table name. Corrected the assertion to target `novara_farm_token_ledger`; this was a test assertion defect, not a production migration error.
- The corrected PostgreSQL 17 replay job passed in GitHub Actions run [49534068597](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49534068597). This proves the selected SQL files execute against the schema-only snapshot and their checked ACL/RLS/definition invariants hold in disposable PostgreSQL. It does **not** prove a full historical migration-chain replay, real-player RPC behavior, transaction rollback, concurrent two-session races, or live Staging compatibility.
- The main browser/unit CI job in run 49534068597 was still in progress at the time of this update; only the disposable PostgreSQL job is confirmed passed.
- No shared Supabase Staging or Production database was modified. No deployment, merge, or load test was performed.

## Disposable RPC behavior smoke tests (2026-12-15)
- Added `tests/sql/novara-farming-feature-rpc-smoke.sql` and wired it into the PostgreSQL 17 migration replay script.
- The test inserts only synthetic adult Telegram-bound players inside the ephemeral database transaction and ends with `ROLLBACK`.
- Verified in PostgreSQL: Cooking checks all ingredients before any deduction (insufficient later ingredient leaves earlier ingredients unchanged); successful Cooking output is not duplicated on same-player replay; cross-player reuse of a Cooking action UUID returns `action_id_conflict`; Fishing consumes exactly one bait and one rod durability on cast; same-player Fishing replay returns the original cast without another debit; cross-player Fishing action UUID reuse is rejected without changing the second player's bait or rod.
- These checks ran successfully in GitHub Actions run [49534490824](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49534490824). Its disposable PostgreSQL job passed all schema restore, migration replay, ACL/RLS, and RPC smoke assertions. The separate browser/unit job was still in progress at documentation time.
- Scope limitation: these are sequential transactional RPC behavior tests. They do not yet exercise two simultaneous PostgreSQL sessions racing the same action UUID, all failure/rollback branches, ledger reconciliation under real wallet purchases, a complete historical migration replay, or shared Staging.

## Concurrent two-session action-ID race verification (2026-12-15)
- Extended the disposable PostgreSQL 17 harness to start two independent `psql` sessions with different synthetic players and the same global action UUID. The first session holds its transaction open for one second after its RPC; the second request starts while the first transaction is still open.
- Both Cooking and Fishing races passed: the first request committed successfully; the second waited on the action-key advisory lock and then returned `action_id_conflict`, with no unique-key race.
- Confirmed by explicit workflow log output in GitHub Actions run [49534744013](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49534744013). All PostgreSQL 17 restore, migration replay, RPC behavior and two-session concurrency checks passed.
- This remains a disposable PostgreSQL test based on the current schema-only snapshot. It is not a complete historical migration replay or a substitute for a separately approved shared-Staging verification.


## Latest economy regression and CI verification (2026-12-15)

- Added a fail-closed regression test to `tests/novara-farming-mixed-economy-simulator.test.mjs` covering all 24 representative delivery-board fixtures (six XP bands × four seasons) and all six candidate daily sale caps (0.25, 0.5, 1, 2, 5 and 10 NOVARA).
- The test requires every candidate cap to retain at least one negative-net board in the sampled matrix and locks the level-88 Winter / 10 NOVARA case at **−0.92 NOVARA**. This is a guard against accidentally treating any tested cap as proof of a sustainable economy; it does not prove every possible player strategy or future balance configuration is loss-making.
- GitHub Actions run [49547934438](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49547934438) passed both jobs: `farming-prototype` (npm install, tests, security/regression checks, browser build, Playwright desktop/mobile screenshot rendering and artifact upload) and `farming-postgres-migrations` (PostgreSQL 17 schema restore, selected Cooking/Fishing/Fish Market migrations, ACL/RLS checks, transactional RPC smoke tests and two-session action-ID race tests).
- Browser smoke artifact `novara-farming-browser-smoke` was retained for this run (8,823,198 bytes; not expired at verification time). Passing screenshot rendering is not equivalent to a full visual, accessibility, or gameplay-interaction audit.
- PR #165 remains Draft, open and unmerged. The branch is not mergeable against its current base; no rebase, retarget, merge, Staging write, Production write, or deployment was performed.
- The 45-day land-cost recovery target remains **unproven**. Daily shop sales remain fail-closed without an active cap configuration; no sale cap, reward schedule, land price, or economy activation was changed. The 1M DAU / 500k peak-concurrency target also remains untested.
