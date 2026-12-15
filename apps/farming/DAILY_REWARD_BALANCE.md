# NOVARA Farming — Daily Reward Balance (Staging proposal)

Status: **implemented in Staging, not activated**. The aggregate daily reward claim RPC, Farming reward ledger event, per-player UTC-day idempotency, shared-pool reservation, and activation gate exist. Delivery and chore claims request XP, subject to the shared 25 XP/day cap; reaching that cap no longer blocks task completion. The aggregate NOVARA reward is claimed separately after all required tasks. Do not treat these figures as live wallet rewards.

## Reward schedule

All amounts are NOVARA Tokens. Rewards are paid only for a successfully completed, server-verified task, once per UTC day. They do not grant extra XP.

| XP level | Deliveries/day | NOVARA per delivery | Max delivery tokens | Chores/day | NOVARA per chore | Max chore tokens | Total daily ceiling |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1–10 | 2 | 0.04 | 0.08 | 3 | 0.01 | 0.03 | **0.11** |
| 11–25 | 3 | 0.04 | 0.12 | 3 | 0.01 | 0.03 | **0.15** |
| 26–50 | 4 | 0.04 | 0.16 | 3 | 0.01 | 0.03 | **0.19** |
| 51–75 | 5 | 0.04 | 0.20 | 3 | 0.01 | 0.03 | **0.23** |
| 76–100 | 6 | 0.04 | 0.24 | 3 | 0.01 | 0.03 | **0.27** |

- Daily maximums are hard ceilings, not guaranteed payouts. Missing tasks means missing rewards; no catch-up or rollover.
- Delivery reward is paid only after requested inventory is consumed and the order is marked complete.
- Chore reward is paid only after its corresponding real farm action is verified and the daily chore claim succeeds.
- A player cannot repeat, reroll, or replay a task to earn again. UTC reset and action UUID idempotency remain authoritative.
- No daily login, streak, ad-view, referral, market-trade, wallet-transfer, or purchase reward is included in this first pass.
- No NOVARA reward grants XP. XP remains governed by the separate shared 25 XP/day cap and existing escalating level curve.

## Land recovery guard

If these gross amounts were the only recurring reward sources, the 45-day gross reference amounts would be 4.95, 6.75, 8.55, 10.35, and 12.15 NOVARA for the five level bands respectively. These are **not land prices**.

The real upgrade calculation must use maximum daily **net** farming earnings, after subtracting unavoidable token costs required to complete all tasks. Current seed prices and future recurring sources must be included. Therefore the land-upgrade RPC must remain fail-closed until the server configuration contains verified net values for every destination level 2–100 and tests prove the 45-day rule. Do not populate or activate land prices from the gross figures above.

## Progression intent

The economy is intentionally slow:
- XP is not increased by token rewards.
- The existing 25 XP/day shared cap remains unchanged. At the current XP curve, level 10 takes at least 453 full-cap days from a fresh account; level 100 takes at least 7,299 full-cap days (20.00 years).
- Higher levels unlock more delivery slots gradually, but the per-delivery NOVARA amount stays flat. This avoids a sudden high-level token multiplier.
- The total daily ceiling rises only from 0.11 to 0.27 NOVARA across all 100 levels.

## Activation checklist

Before enabling this schedule, a separate migration must:
1. Review and activate a versioned server-owned reward schedule only after the net-earnings audit is verified. The claim RPC already enforces one claim per player per UTC day transactionally.
2. If changing to per-delivery or per-chore payouts, pay them atomically with inventory consumption, task completion, and the existing idempotency record; the current implementation instead pays one aggregate claim after all tasks.
3. Keep the existing Farming reward ledger/cap row and replay/concurrency tests passing, and add UTC-midnight boundary tests.
4. Preserve every existing token-ledger event type and exclude market transfers, tap mining, retired multiplayer rewards, referrals and manual grants from farming earnings.
5. Calculate destination-level net earnings after required seed/production costs and prove the 45-day formula for levels 2–100.
6. Pass CI and Staging end-to-end tests before anyone applies migrations or enables land upgrades.

No reward-schedule activation migration is applied by this proposal. The separate XP-cap claim-completion migration is applied to NOVARA-STAGING only; it does not activate any NOVARA reward schedule.


## Ledger integration finding (Staging schema audit)

The existing primary `novara_token_ledger` currently accepts only `mining` and `referral` event types. Do not widen that production-facing ledger constraint as a shortcut for Farming rewards. Farming wallet adjustments are already represented by `novara_farm_token_ledger`, and fixed-price crop-shop payouts draw from the shared `novara_game_economy` pool under a row lock while increasing `pool_used`.

A future daily-task reward migration must therefore:
- Add a dedicated, constrained Farming task-reward event type to `novara_farm_token_ledger`.
- Use a separate per-player/per-UTC-day claim record with unique task identity and action UUID idempotency.
- Atomically consume/complete the delivery or chore, add the reward ledger entry, and reserve the payout against the same capped game pool.
- Enforce the level-band daily ceiling (0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA) transactionally under the player lock and pool row lock.
- Keep market transfers out of the farming reward budget and never create a second currency.
- Add replay, concurrent-claim, pool-exhaustion and daily-cap boundary tests before activating any schedule version.

This is an implementation constraint discovered from the live Staging schema, not a change to the proposed reward amounts. No token reward has been activated by this audit.


## Daily token reward claim RPC (Staging only; schedule remains inactive)

Implemented on the Farming feature branch and applied to Staging:
- Five versioned schedule amounts are represented as configuration columns: levels 1–10 = 0.11, 11–25 = 0.15, 26–50 = 0.19, 51–75 = 0.23, 76–100 = 0.27 NOVARA/day. These are proposed values, not a live promise.
- One claim per player per UTC day is enforced by a primary key on (telegram_user_id, reward_day), plus a unique action UUID.
- Claim requires all three daily chores and the level-band delivery quota: 2 / 3 / 4 / 5 / 6 completed deliveries for the corresponding level bands.
- The claim RPC locks the player, then the shared game-pool row; checks the active schedule and available pool; reserves pool_used; and writes the Farming reward ledger entry in the same transaction.
- New ledger event type is `farm_daily_task_reward`; the primary mining/referral token ledger was not modified.
- RLS is enabled on the claim table and direct table privileges are revoked. RPC execute is service_role only; anon/authenticated execute is false.
- Worker route and Farming client action were added. The chore board only presents the claim button when the server reports an active daily reward schedule.
- Staging currently has zero active schedules and zero daily reward claims. Therefore no NOVARA reward has been issued by this feature; the UI remains in the inactive state until an explicitly reviewed schedule is activated.

Still required before activation: synthetic player end-to-end tests for completion gating, all five level bands, same-action replay, different-action same-day replay, concurrent duplicate claims, pool exhaustion, and UTC midnight boundaries. Then run full CI and review schedule values/terms before activating a schedule. Production has not been changed.


### Staging verification results (synthetic records; rolled back/cleaned)

- All five reward bands returned the configured amount at boundary levels 1, 11, 26, 51 and 76.
- Three-chores gate rejected a player with only two chore claims.
- Delivery quota gate rejected a level-1 player with only one completed delivery.
- Pool-exhaustion guard rejected a claim when only 0.01 NOVARA remained available.
- Replaying the same action UUID returned duplicate success without a second ledger entry.
- A second action UUID for the same player/day was rejected.
- Two simultaneous claims with different action UUIDs produced exactly one successful 0.11 NOVARA reward and one `daily_reward_already_claimed` response.
- The shared pool reservation matched the successful reward amount. All temporary players, bindings, farm rows, task rows, claim/ledger rows and temporary schedule were deleted; pool_used was restored to 0.
- After cleanup, Staging showed 0 active schedules, 0 persistent daily claims, 0 synthetic players and 0 daily-task reward ledger rows.

These are focused transaction/concurrency tests, not a large-scale load test. No live reward schedule has been activated.


## XP-cap task completion correction (2026-12-15)

A Staging rollback-only probe showed that the earlier claim RPCs rejected valid chore and delivery claims once daily XP reached 25. This could block a level-76–100 player from finishing the six-delivery board and all three chores. The feature branch now treats the cap as an XP-award limit only: claims still complete, while novara_farm_award_xp returns the actual award (possibly zero). Chore claim rows allow xp_awarded = 0 and responses distinguish actual xpReward from nominal xpRequested.

Migration `20261215171558_novara_farming_xp_cap_claim_completion` is now applied persistently to NOVARA-STAGING. A rollback-only transaction using the migrated functions tested all four seasons × five boundary levels (20/20 cases). Each player completed the full 2/3/4/5/6 delivery quota and all three chores, and claimed the matching 0.41/0.61/2.01/2.51/6.01 NOVARA test reward. XP stayed within the shared 25/day cap and pool deltas matched rewards exactly. The transaction was rolled back; a follow-up read confirmed no synthetic players, bindings, farms, schedules or reward claims remained and pool_used was still zero. A separate cap-at-25 transaction confirmed chores and deliveries complete with zero additional XP, same-action retries are idempotent, a second chore claim is rejected, and the daily XP total remains 25. UTC day/season boundary calculations passed. Four simultaneous sessions racing duplicate chore and delivery claims produced exactly one success per task and a controlled already-claimed response for each competing call. A separate two-session aggregate reward race produced exactly one 0.41 NOVARA claim and one daily_reward_already_claimed response. A pool-exhaustion probe with only 0.01 NOVARA remaining returned game_reward_pool_exhausted without inserting a claim. All test rows and temporary schedules were deleted, and pool_used returned to zero. Supabase Security, Performance and Health checks reported no warning findings. These are targeted transaction/concurrency tests—not a large-scale load test or a live-clock claim spanning midnight. Keep the real reward schedule inactive until remaining validations and explicit economy approval.

## Input-cost audit: current task board is not yet a viable earning source

The server daily-board generator currently assigns fixed items in order: sunflower, wheat, potato, carrot, tomato, sunflower. Quantity is `1 + mod(order_no + XP_level, 2)`. It does not filter by XP unlock or season.

Server-authoritative seed costs:
- Sunflower: 0.01 NOVARA; XP level 1; Spring/Summer.
- Wheat: 5.00 NOVARA; XP level 5; all four seasons.
- Potato: 0.10 NOVARA; XP level 1; Summer/Autumn/Winter.
- Carrot: 0.50 NOVARA; XP level 2; Spring/Autumn.
- Tomato: fruit seed costs 5.00 NOVARA, requires XP level 13, and gives 3–5 harvests (effective 1.00–1.67 NOVARA per tomato); Spring/Autumn only.

The current daily token reward is a single aggregate amount after all chores and required deliveries. The delivery claim consumes inventory and awards XP; it does not pay the proposed 0.04 per delivery independently. The chore claim awards XP only; it does not pay the proposed 0.01 per chore independently.

Illustrative self-production input costs (one seed per normal crop, tomato seed amortized over 3–5 yields; chores are performed while growing a required delivery crop):

| XP band | Odd-level delivery seed cost | Even-level delivery seed cost | Aggregate token reward |
|---|---:|---:|---:|
| 1–10 | 10.01* | 5.02* | 0.11 |
| 11–25 | 10.11 | 5.22 | 0.15 |
| 26–50 | 11.11 | 5.72 | 0.19 |
| 51–75 | 12.11–12.78 | 7.72–9.05 | 0.23 |
| 76–100 | 12.13–12.80 | 7.73–9.06 | 0.27 |

*Wheat is locked until level 5, so levels 1–4 cannot self-produce the current board's wheat order. These values are input-cost illustrations, not guaranteed spend: players may use saved inventory or the player market, but that changes the cost source rather than proving positive net earnings.*

Current board season mismatches:
- Level 26+ always includes carrot, but carrot cannot be planted in Summer/Winter.
- Level 51+ always includes tomato, but tomato cannot be planted in Summer/Winter.
- The board does not account for these restrictions when generating orders.

**Conclusion:** the proposed token amounts are gross daily payouts, not positive net daily earnings. Under self-production, seed costs exceed the reward by a wide margin. No land price can be derived from these figures, and the 45-day guarantee is not satisfied by the current reward/task design.

A new board version must select only level-unlocked, in-season items, and its token reward must cover the validated recurring input cost with a positive net amount. Only after that can a server-side per-level net-earnings schedule be audited and used to calculate `ceil(45 × daily_net)`. No reward amount, seed price, or land price was changed in this audit.


## Superseding 45-day task-economy candidate (inactive simulation, 2026-12-15)

The original 0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA proposal above is retained as historical baseline only; it is not sufficient to cover the current delivery-input ceilings. A new candidate model proposes aggregate daily rewards of **0.41 / 0.61 / 2.01 / 2.51 / 6.01 NOVARA** for levels 1–10, 11–25, 26–50, 51–75, and 76–100 respectively.

Each candidate amount is the maximum eligible delivery-board seed input across every level and all four seasons in its XP band, plus a 0.01 NOVARA positive-net floor. Seed prices, unlock levels, and the 2/3/4/5/6 delivery counts remain unchanged. The model evaluates 400 level-season combinations.

For the 45-day rule, the land-price ceiling uses the full candidate daily reward as the maximum possible net task earning. This assumes zero marginal cost for inventory already held or acquired cheaply through the player market, so a player cannot recover sooner merely because their input cost is below the nominal seed price.

| XP level | Candidate daily reward | Maximum delivery input |
|---|---:|---:|
| 1–10 | 0.41 | 0.40 |
| 11–25 | 0.61 | 0.60 |
| 26–50 | 2.01 | 2.00 |
| 51–75 | 2.51 | 2.50 |
| 76–100 | 6.01 | 6.00 |

Because the upgrade RPC permits any XP level greater than or equal to the next land level, a level-100 player can upgrade any destination from 2–100. Therefore all 99 land destination rows must use the highest eligible daily net (6.01 NOVARA), producing a candidate land price of **271 NOVARA per upgrade**. Cheaper destination-tier prices would break the 45-day rule for high-XP players with lower land levels. These remain simulation values only. A source-level audit now confirms that the three daily chores (plant, water, harvest) can all be completed on one crop that is also used for one of the daily deliveries: each chore target is one action, field actions operate on the same plot lifecycle, each delivery consumes one harvested unit, and every level band has at least two delivery slots. The selected crops are XP-unlocked, in-season field crops within the tier seed-cost ceiling; the highest eligible growth time under the delivery selector is short enough for a same-day cycle. This means the chore set does not inherently require an additional seed when the player uses a delivery crop for the chore actions. Runtime Staging proof across all level/season combinations and a full task-day transaction simulation are still required. The 3B game pool also needs an explicit daily task budget. At 1M DAU all in the highest tier, task rewards alone would reserve 6.01M NOVARA/day; the entire 3B pool would last about 499.17 days only if no other game feature used it. No schedule or land price has been activated.
