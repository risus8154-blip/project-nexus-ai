# NOVARA NPC family lifecycle and lineage

## Purpose

This module models family events as a deterministic, replayable domain transition. It is an additive foundation for the persistent 90,000-person population; it does not seed canonical families or mutate production data.

## Supported lifecycle events

- Birth and adoption establish one or two parent-to-child bonds.
- Guardianship establishes a distinct guardian bond without rewriting biological/adoptive parentage.
- Partnership start/end creates reciprocal bonds and preserves ended history.
- Death archives active bonds and marks the NPC deceased.
- Migration preserves family bonds; household membership and location changes remain separate domain operations.

Every event carries an ID, idempotency key and world tick. The pure transition rejects duplicate keys, unknown NPCs, backwards time, invalid age roles, self-links and lineage cycles. Bond records retain source event IDs for auditability.

## Important boundaries

- A generated household grouping is not proof of parentage. Never infer canon family trees solely from shared housing or age.
- The caller must authenticate and authorize each event, validate NPC existence and current life state, then persist the event and resulting state atomically on the server.
- This in-memory reducer is not a database transaction, distributed lock, or cross-region consistency mechanism.
- Adoption and guardianship must remain distinct from biological parentage in dialogue, quest logic and privacy policy.
- Partnership is an authored social status, not a marriage, reproduction, ownership, or gameplay entitlement unless a separately reviewed rule explicitly defines it.
- Death is currently terminal in this domain model. Resurrection, reincarnation, inheritance, estate settlement and NPC replacement are not implemented.
- Migration does not silently break relationships or move an entire household. Household split/merge and custody changes need their own validated events.
- No NOVARA, inventory, quest, employment, or player account changes are performed here.

## Next integration gates

1. Add authoritative server command handlers with permission checks and idempotency constraints.
2. Define persistence schema and RLS only after inspecting the actual Supabase schema; migrations require explicit approval.
3. Add event ordering/concurrency tests and atomic event-plus-checkpoint persistence.
4. Connect relationship changes to privacy-scoped NPC memory and dialogue context.
5. Add authored family profiles and age/consent rules before enabling births, adoption or partnership in a live world.
6. Load-test bounded simulation and verify recovery/replay before any production rollout.
