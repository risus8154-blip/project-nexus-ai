# NOVARA NPC Settlement Daily Dynamics

This batch adds read-only settlement-level simulation inputs:

- Household preferences and unmet needs aggregate into category demand forecasts.
- Competing open businesses receive bounded demand-share estimates influenced by quality and reputation.
- Business forecasts estimate customer units, revenue opportunity and supply shortfall; they do not change prices, stock, treasury or sales.
- Family care assessment identifies dependant/caregiver coverage gaps and reports covered, strained or critical status without creating guardianship or assigning legal responsibility.
- Household pressure is surfaced for later story, schedule and community-response systems.

All forecasts are deterministic for a given input snapshot and are presentation/planning data only. A server-authoritative simulation must validate the snapshot version, apply authored world rules, persist resulting events idempotently and keep financial settlement separate.
