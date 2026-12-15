# NOVARA Farming Economy Audit

**Branch:** `integration/novara-farming-main`  
**Updated:** 2026-12-15  
**Audit basis:** canonical client crop catalogue, server SQL delivery selector/season map, land-upgrade RPC, economy contract tests, and existing 24-hour simulation records.  
**Status:** candidate model and regression coverage added; reward/land activation remains blocked. XP-cap claim-completion migration `20261215171558` is applied to NOVARA-STAGING only; no production deployment or live reward configuration change was performed.

## Verified rules and implementation

- All 23 field-crop seed prices and XP unlock levels are fixed per crop. XP level unlocks a crop; it does not change that crop's seed price.
- The server delivery selector only chooses crops unlocked for the player, available in the current server season, and within the per-order seed-price ceiling.
- Daily delivery counts are 2 / 3 / 4 / 5 / 6 for XP bands 1–10 / 11–25 / 26–50 / 51–75 / 76–100. Every new order is quantity one.
- The daily NOVARA reward is one aggregate claim after all required deliveries and all three chores. The existing 0.11 / 0.15 / 0.19 / 0.23 / 0.27 schedule is historical baseline only and remains inactive.
- Land upgrade checks XP eligibility before charging. Its server formula is `ceil(45 * max_daily_net_earnings)`; it requires an active, valid reward schedule and active destination-level economy row.
- Bootstrap contains no active daily reward schedule or land-economy rows. Missing configuration fails closed.
- Field-crop direct-sale payout also fails closed without an active per-player daily sale-cap row. Fruit timing remains inactive.

## Candidate task reward and 99-level land price matrix

The server selector's per-order seed-price ceilings and the actual eligible crop catalogue give these conservative maximum delivery-input bounds. The bound deliberately assumes every order in a board could select the most expensive eligible crop in that XP band; it is not a claim that the deterministic selector will select that crop on every order.

| XP band | Deliveries | Per-order seed ceiling | Maximum board input bound | Candidate aggregate reward | Minimum self-production net at the bound |
|---|---:|---:|---:|---:|---:|
| 1–10 | 2 | 0.20 | 0.40 | 0.41 | 0.01 |
| 11–25 | 3 | 0.30 | 0.60 | 0.61 | 0.01 |
| 26–50 | 4 | 0.50 | 2.00 | 2.01 | 0.01 |
| 51–75 | 5 | 0.75 | 2.50 | 2.51 | 0.01 |
| 76–100 | 6 | 1.00 | 6.00 | 6.01 | 0.01 |

The 400-case bound check covers all 100 XP levels × four seasons. The regression test derives eligible crops from the checked-in client catalogue and server SQL selector/season map, confirms there are no empty level/season boards, and verifies the maximum input bound for each band. It checks client/server seed-price and unlock parity for all 23 field crops, including the actual server seed-purchase cost and unlock cases; it also checks that eligible delivery crops mature within 9,360 seconds (2 hours 36 minutes) under the current timer catalogue.

**Land price candidate:** the upgrade RPC permits a player whose XP level is greater than or equal to the next land level to purchase that sequential next upgrade. Therefore a level-100 player can eventually be eligible for every destination from level 2 through 100. To prevent a high-XP player from recovering a low-destination upgrade faster than 45 days, all 99 destination levels use the highest eligible daily reward ceiling, 6.01 NOVARA:

`ceil(45 × 6.01) = 271 NOVARA`

A 99-row candidate CSV has been added at `apps/farming/land-upgrade-candidate-prices.csv`. Every row is explicitly marked `INACTIVE_CANDIDATE`; it is not a migration or live price configuration. The regression test checks all 99 destinations (2–100) use 271 and that the price divided by the maximum daily net ceiling is at least 45 days.

### Critical interpretation

The 6.01 figure is the **maximum possible daily net ceiling** under a zero-marginal-cost inventory case (for example, existing inventory or inventory acquired through player-to-player transfer). Player-to-player trades redistribute existing NOVARA and do not mint system tokens. Using the full reward as the maximum net avoids underpricing land for a player whose delivery inventory has no additional marginal token cost.

For a player who must replace every delivery item by purchasing seeds, the candidate reward leaves only 0.01 NOVARA after the maximum board input. That means many players can take substantially longer than 45 days to recover an upgrade. The 45-day formula is a minimum recovery-time protection against the highest legitimate daily net, not a promise that every player will recover the cost in exactly 45 days.

Source-level chore-overlap audit (2026-12-15): the daily board defines exactly one plant, one water and one harvest chore. The server field-action RPC performs those three actions against a single plot lifecycle; harvesting creates one inventory unit; each delivery consumes one unit; and every XP band has at least two one-unit delivery slots. Therefore one of the required delivery crops can be used to satisfy all three chore actions, with its harvested unit then submitted for that delivery, without a separate chore-only seed. The delivery selector also filters by XP unlock and current season, and the crop timer bound above is within a daily cycle. New regression assertions cover this server-source contract and compare delivery selector prices/unlocks with actual seed-purchase rules. A rollback-only Staging task-day transaction has now passed across all 4 seasons × 5 XP-band boundaries (20/20 cases) after the persistent XP-cap migration. UTC day and season boundary calculations were also checked. The candidate has not been activated.

## Shared 3B pool exposure

At the highest-tier candidate reward of 6.01 NOVARA, the following scenarios show the theoretical pool use if every claimant is eligible for the highest reward and the entire 3B pool is dedicated only to this Farming reward:

| Daily claimants | Daily issuance | Dedicated 3B pool runway |
|---:|---:|---:|
| 100,000 | 601,000 | 4,991.7 days (13.67 years) |
| 250,000 | 1,502,500 | 1,996.7 days (5.47 years) |
| 500,000 | 3,005,000 | 998.3 days (2.73 years) |
| 1,000,000 | 6,010,000 | 499.2 days (1.37 years) |

These are capacity scenarios, not DAU forecasts. The game pool is shared with other NOVARA issuance, so actual available runway would be shorter. Peak concurrency is not the same as daily claimants; a 500,000 concurrent-user load test is still required for lock contention, pool reservation latency, retries, and simultaneous exhaustion. The current SQL row lock is a correctness guard, not evidence of that scale test.

### Shared-pool reserve sensitivity

The 3B pool is shared with Mining and other game issuance; it must not be assumed to be Farming-only. At the highest candidate reward (6.01 NOVARA per daily claimant), the daily Farming demand and runway for selected reserve sizes are:

| Daily high-tier claimants | Daily Farming demand | 10% pool reserve (300M) | 25% reserve (750M) | 50% reserve (1.5B) |
|---:|---:|---:|---:|---:|
| 500,000 | 3.005M | 99.8 days | 249.6 days | 499.2 days |
| 1,000,000 | 6.010M | 49.9 days | 124.8 days | 249.6 days |

At 1M high-tier daily claimants, Farming alone would consume about 0.2003% of the full 3B pool per day; at 500k, about 0.1002%. These are stress scenarios, not expected usage or a pool-allocation recommendation. A signed daily Farming issuance budget must be chosen alongside the budgets for Mining, referrals and other game rewards before activation.

## Existing sale/crop simulation findings

The separate 24-hour mixed-crop simulator notes show that direct shop-sale net can be negative after mandatory delivery seed replacement in some sampled level/season boards, even with high candidate sale caps. Direct shop-sale proceeds are not used in the task-only 45-day land formula, and player-to-player transfers are excluded as system issuance. Fruit is inactive and excluded from any active earning assumption.

The older sale-cap simulations are idealized best-case planning models, not measured player forecasts. They do not justify activating a sale cap or treating crop-shop proceeds as guaranteed daily earnings.

## NOVARA-STAGING read-only and rollback verification (2026-12-15)

The connected staging project is NOVARA-STAGING (hzritlnejleigokmrimy), status ACTIVE_HEALTHY. Read-only inspection confirmed a 3,000,000,000 NOVARA shared pool, pool_used = 0, zero reward-schedule rows, zero farm rows, and zero daily task claims at the time of inspection. One pre-existing player record was present; its identity was not used for testing.

A read-only SQL evaluation called the server delivery selector across all 100 levels × four seasons = 400 boards, using a synthetic non-account identifier and a fixed test date. Results: zero missing orders; maximum observed board seed input 2.70 NOVARA; minimum observed reward-minus-input net 0.01; maximum observed growth time 9,360 seconds; and zero boards where candidate reward fell below the observed input plus the 0.01 buffer. The selector's per-order seed ceiling independently bounds total board input at 0.40 / 0.90 / 2.00 / 3.75 / 6.00 for the five level bands. A separate eligible-crop envelope calculation found the highest self-produced best-case net at 5.95 NOVARA/day (six 0.01 seeds against a 6.01 reward); the zero-marginal-cost ceiling remains 6.01. Thus 271 NOVARA is above both 45-day multiples (267.75 and 270.45 respectively), but remains inactive.

### XP-cap task-completion defect and correction

A rollback-only Staging reproduction at xp_awarded = 25 returned xp_daily_cap_reached for both a valid chore claim and a valid delivery claim. This proved the top-level daily board could become unclaimable even though the XP cap should limit progression, not prevent a player from finishing already-earned tasks.

The feature branch changes that contract, and migration `20261215171558_novara_farming_xp_cap_claim_completion` has now been applied persistently to NOVARA-STAGING:
- Chore and delivery claims are allowed after the 25 XP/day cap.
- The XP award helper still caps actual XP at 25; claims beyond the cap record and return zero actual XP.
- Chore-claim xp_awarded now permits 0, so the record reflects the actual award rather than pretending XP was granted.
- Responses expose xpReward (actual awarded) and xpRequested (nominal task XP).

A rollback-only end-to-end Staging transaction temporarily installed the branch's updated two claim functions and the 0–2 chore XP constraint, then created five synthetic players at boundary levels 1, 11, 26, 51 and 76. For each player it generated the live-season board, purchased seeds, planted/watered/harvested every delivery crop, claimed all three chores, claimed every delivery and claimed the matching temporary aggregate reward. All five passed: 2/2, 3/3, 4/4, 5/5 and 6/6 deliveries respectively; each completed 3/3 chores; actual XP awards were 11, 16, 20, 24 and 25; aggregate rewards/pool deltas were 0.41, 0.61, 2.01, 2.51 and 6.01 NOVARA. The level-76 test reached the 25 XP cap but still completed all six deliveries and all chores. The transaction was rolled back. A follow-up read-only check confirmed zero synthetic player/binding/farm rows, zero temporary schedule/claims, and pool_used = 0. The only persistent Staging schema change is the reviewed XP-cap claim-completion migration; no reward schedule or land configuration was activated.

After the persistent migration, the actual Staging RPCs passed all 20 task-day cases (four seasons × five XP-band boundaries). Each case completed the expected delivery quota, all three chores, and its matching test reward; pool delta exactly matched the reward. A separate cap-at-25 test confirmed chore and delivery claims return success with `xpReward: 0`, same-action retries return duplicate success, a second chore action is rejected as already claimed, and daily XP remains exactly 25. UTC day-boundary conversion (23:59:59.999999 UTC to 00:00:00 UTC), offset-equivalent timestamps, and all four season transition instants were checked. A four-session concurrency test submitted two chore claims and two delivery claims simultaneously for one synthetic player: exactly one chore and one delivery succeeded, with the competing calls returning `chore_already_claimed` and `delivery_already_claimed`. All temporary rows were deleted and pool_used returned to zero. The migration is recorded in Supabase history as version `20261215171558`; the matching SQL patch is tracked at `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql`. Additional post-migration checks: pool exhaustion with only 0.01 NOVARA remaining returned `game_reward_pool_exhausted` and wrote no claim; two concurrent aggregate daily-reward claims for one eligible synthetic player produced exactly one 0.41 NOVARA success and one `daily_reward_already_claimed` response. The temporary schedule, player, claim and ledger rows were removed and `pool_used` returned to zero. Supabase Security, Performance and Health checks reported no warning findings. Remaining work: a clock-driven claim across the actual UTC midnight and large-scale load tests (including the 500k peak-concurrency target).

## Activation blockers

1. **Do not activate the candidate reward schedule or the 99 prices yet.** The XP-cap migration is persistent on Staging and all 20 season/band task-day cases pass. A real claim crossing the live UTC midnight and the remaining pool/load tests are still outstanding.
2. **Pool budget is not approved.** At 1M highest-tier daily claimants the candidate alone would use 6.01M NOVARA/day, about 499 days of a dedicated 3B pool. Other game issuance shortens this runway.
3. **No true multi-session stress test has been run for 500k peak concurrency.** Existing sequential and transaction-level guards do not prove production-scale throughput.
4. **Sale-cap economics remain separate and blocked.** No active per-player sale cap exists; do not use shop-sale margins as task reward net.
5. **Staging PostgreSQL validation remains partial.** All 20 season/band cases, cap-at-25 idempotency, simultaneous chore/delivery duplicate claims, pool exhaustion, and concurrent aggregate reward claims pass. A clock-driven claim across UTC midnight and larger multi-session/load tests remain.
6. **The latest model test must pass CI** before the candidate is treated as a reproducible code-level result.

## Safety boundary

Keep the reward schedule, land-economy rows, sale-cap configuration, and fruit timers inactive. The candidate CSV is documentation only. The XP-cap claim-completion schema migration is applied to Staging only. No reward/land/sale configuration activation, wallet activation, production deployment, or merge is authorized by this audit. Mining and the shared NOVARA wallet remain preserved.
