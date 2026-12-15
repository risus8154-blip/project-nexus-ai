# NOVARA Farming Economy Audit

**Branch:** `integration/novara-farming-main`  
**Audit basis:** source review of `supabase/bootstrap/novara_staging_schema.sql` and `tests/novara-farming-economy-contract.test.mjs`.  
**Status:** design/code review only; no live Supabase query or production deployment was performed.

## Verified implementation

- Seed purchase prices are fixed in the server-side `novara_farm_action` RPC. Crop XP level checks unlock crops; the price expression does not scale with player level.
- Crop grow times and harvest yields are server-authoritative. A field harvest stores one produce item; it does not directly mint NOVARA.
- Crop sale is a separate server-side action. Sale proceeds are constrained by an active daily per-player sale-cap row and the shared game reward pool. If the cap is not configured, the sale RPC fails closed.
- Daily delivery boards are generated from unlocked, in-season crops whose seed cost is within the level-band delivery budget. Delivery quantities are one item per order.
- Daily delivery counts are 2 (levels 1–10), 3 (11–25), 4 (26–50), 5 (51–75), and 6 (76–100). Three daily chores are also required for the daily NOVARA reward.
- The daily reward schedule has default amount fields of 0.11, 0.15, 0.19, 0.23, and 0.27 NOVARA by level band. These are schema defaults, not an active reward schedule.
- Land upgrade requires the matching XP level before payment. The server calculates the upgrade price as `ceil(45 * max_daily_net_earnings)`, and requires an active, currently valid reward schedule plus an active land-economy row for the destination level.
- No daily reward schedule or land-economy configuration rows are inserted by the bootstrap. Both remain fail-closed until an audited configuration is deliberately added.

## Economy activation blockers

1. **The 6.01 NOVARA/day figure is not yet an audited earning result.** The current test uses 6.01 only as an arithmetic fixture to verify that `ceil(45 * 6.01) = 271`. It does not derive 6.01 from crop cycles, sale prices, seed costs, task requirements, sale caps, or a player action budget. Do not use 6.01 to populate production land-economy rows or advertise a guaranteed earning rate.
2. **The daily sale cap has no active configured value.** Until a cap is selected and stress-tested against pool funding, crop sales cannot be treated as a predictable daily earning stream.
3. **The five reward amounts are defaults only.** They must be evaluated alongside the sale cap and the shared game-pool funding model. A default value must not be mistaken for a currently claimable reward.
4. **The 99 land-level price schedule is not populated.** The schema supports one audited row for each destination level 2–100, but no per-level earnings evidence currently exists to fill those rows responsibly.
5. **A complete net-earnings simulation is still required.** It must model all crop seasons, crop growth durations, seed prices, sale prices, daily board eligibility, inventory consumption, plot/action limits, sale cap, daily reward, and pool exhaustion. It must include conservative, expected, and highly-active player scenarios, plus exploit/automation pressure.
6. **Staging PostgreSQL runtime validation is outstanding.** CI tests and browser smoke tests do not replace applying the schema to an isolated staging database and exercising transactions, constraints, and concurrent claims there.

## Safe next gate

Keep reward schedules, land-economy rows, and sale-cap configuration inactive/empty until the above model is reproducible and independently reviewed. Then run the audit against an isolated staging database, add regression tests for the resulting 99-level schedule, and only afterward consider a separately approved activation. This audit does not authorize production deployment, live migrations, wallet activation, or merging the draft PR.
