# NOVARA NPC Life, Memory and Daily Simulation

## Purpose

This document describes the next additive simulation layer for the 90,000-inhabitant NOVARA world. The TypeScript modules in this folder are deterministic domain logic and offline/testable building blocks. They are not yet connected to a production database, live game server, Unreal actor lifecycle or player economy.

## Life history and memory

- Every accepted life event has a stable event ID and idempotency key.
- Replayed requests with an already-processed idempotency key are ignored by the domain function.
- Events are append-only in the returned state; the server persistence layer must commit the event, derived memory and checkpoint atomically.
- Memories retain source-event provenance, owner NPC, confidence, emotional weight, visibility, related NPC IDs and world-tick timestamps.
- Critical, long-term and routine memories have separate retention caps. Low-emotion routine events need not become memories.
- Dialogue context selection is bounded to 32 memories and scoped to the NPC whose memory is being selected. A future conversation service must separately enforce player permissions and visibility before showing any information to a player.
- NPC private memories are not player-private data. They remain server-side character state and must never expose secrets or personal player data.

## Daily life

- A trusted authoritative world clock advances each NPC.
- Schedule blocks determine the NPC's current coarse activity and destination.
- Needs track energy, hunger, social contact, safety and health on normalized 0..1 scales.
- Critical needs generate structured warning codes; presentation and decision systems can respond without relying on free-form model output.
- Distant catch-up is split into bounded deterministic windows. The server can process a population batch without creating a rendered actor for each inhabitant.
- The current rates are prototype tuning values, not final balance.

## Age and family

- NPC age is calculated from birth tick, current tick and the configured world-year length.
- The population generator creates life stages and household groupings. The current household graph is an initial scaffold; its kinship inference is intentionally simple and must be replaced by authored/validated family composition rules before canon population seeding.
- Birth, adoption, guardianship, partnership, death, migration and household split/merge require explicit event types and server validation in a later migration.
- Do not generate biologically impossible family links or silently rewrite established family history when generator versions change.

## Simulation tiers

1. Near: server-authorized interaction and full presentation for NPCs close to players.
2. Regional: schedule, needs, travel goals and selected social events at coarse intervals.
3. Distant: deterministic aggregate catch-up with bounded event generation.
4. Dormant: checkpointed state, updated only when a world event or player interaction requires it.

A tier change must not erase memories, relationships, inventory provenance or event history.

## Security and economy

- NPC dialogue is a presentation/intent layer only.
- A trade, work order, quest, service or item transfer must be validated by a server-owned transaction with idempotency, permissions, stock, price, prerequisites and inventory checks.
- NPC simulation cannot mint NOVARA, items or rewards directly.
- Client-supplied NPC state, memory, schedule, inventory, relationship values and world ticks are untrusted.
- No service-role keys or privileged secrets belong in the client.

## Next integration gates

1. Validate and version the event schema.
2. Design Supabase tables and RLS only after inspecting existing schema and access patterns.
3. Implement atomic server-side event + memory + checkpoint writes.
4. Add migration-safe NPC identity and family graph seeding.
5. Add deterministic region worker and bounded catch-up queues.
6. Connect Unreal presentation and player interaction without making the client authoritative.
7. Run TypeScript, unit, security, concurrency, replay/idempotency and load tests before any staging deployment.

## Current limitations

- No persistent NPC population has been seeded into Supabase.
- No 90,000 NPC background simulation is deployed.
- No 90,000 actors are spawned or rendered in Unreal.
- No economy or player data is changed by these modules.
- CI/test success must be confirmed from GitHub checks before treating this batch as validated.
