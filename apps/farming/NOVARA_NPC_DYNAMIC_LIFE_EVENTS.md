# NOVARA dynamic NPC life events

## Scope
This batch adds a typed, append-only event vocabulary and a pure proposal validator for major changes in an inhabitant's life: job loss, new employment, marriage, family disputes, friendship formation, migration, and business opening/closure.

## Evidence and consent
- Every proposal requires verified authoritative evidence; client dialogue alone cannot create a life event.
- Marriage, friendship formation and voluntary migration require an explicit mutual-consent signal.
- Marriage and business ownership events require all participants to be verified adults (18+ world-years).
- Events require stable IDs/idempotency keys, monotonic world ticks at persistence time, and event-specific evidence references.
- Invalid, under-evidenced or non-consensual proposals are rejected without changing state.

## Persistence and simulation integration
Accepted proposals are immutable event records only. A server transaction must atomically append the event, update the relevant domain aggregate (employment, family/relationship, settlement membership or business registry), derive owner-scoped memories, and checkpoint versions. This module does not perform that transaction.

Relationship consequences must be applied through the directional social relationship engine, with evidence and bounded deltas. Family bonds must be changed through the family lifecycle engine. Job/payroll/business and migration aggregates remain server-authoritative.

## Explicit non-effects
No NPC is actually hired/fired/married/moved; no business is created/closed; no relationship score, inventory, wallet, NOVARA balance, household membership or player data is mutated by this proposal validator. It does not invent evidence or autonomously decide that two NPCs consent.
