# NOVARA atomic NPC life-event coordination

## Transaction boundary
The coordinator validates an event, computes family/social/memory snapshots from authoritative snapshots, and returns one complete write set. The storage adapter must commit the event log, participant memory histories, family graph, social graph and domain outbox records in one serializable transaction.

## Required database guarantees
1. Lock or compare-and-swap every aggregate listed in expectedAggregateVersions.
2. Enforce unique constraints on event ID and idempotency key.
3. Persist every write-set member or none; never partially update family/social/memory state.
4. On version conflict, reload all affected aggregates and rebuild the plan; never retry a stale write set.
5. Use a transactional outbox for employment, business and settlement events. Owning services consume each event idempotently and update their aggregates transactionally.
6. Never let client payloads write NOVARA, inventory, treasury, payroll, player balances or permissions.

## Planned effects
- Marriage: reciprocal partner family bonds, reciprocal partner relationship records and private memories for both participants.
- Friendship: reciprocal directional social records and participant memories.
- Family dispute: directional bounded relationship strain and memories; no automatic separation or guardianship change.
- Job loss / employment change: employment-domain outbox event and personal memories.
- Business open / close: business-domain outbox event and personal memories.
- Migration: settlement-domain outbox event and personal memories; kinship is preserved.

## Limitation
This is a pure coordinator and transaction-adapter contract, not a live Supabase implementation. No schema, RLS policy, migration, production service or player data is changed. A Supabase adapter must follow inspection of the real schema and transaction/RLS semantics.
