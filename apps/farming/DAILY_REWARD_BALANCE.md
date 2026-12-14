# NOVARA Farming — Daily Reward Balance (Staging proposal)

Status: **designed, not activated**. This schedule is the first conservative balance pass. The current daily delivery/chore RPCs remain XP-only until a reviewed server migration implements the reward ledger and all token caps. Do not treat these figures as live wallet rewards.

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
1. Store a versioned server-owned reward schedule and enforce the per-player UTC daily token ceiling transactionally.
2. Pay delivery/chore rewards atomically with inventory consumption, task completion, and the existing idempotency record.
3. Add a daily token-reward ledger/cap row and replay/concurrency tests.
4. Preserve every existing token-ledger event type and exclude market transfers, tap mining, Ludo, referrals and manual grants from farming earnings.
5. Calculate destination-level net earnings after required seed/production costs and prove the 45-day formula for levels 2–100.
6. Pass CI and Staging end-to-end tests before anyone applies migrations or enables land upgrades.

No Supabase migration is applied by this proposal.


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
