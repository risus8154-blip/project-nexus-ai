# NOVARA NPC social relationship engine

## Model
Relationships are directional: A's trust, fear, affection, respect and debt toward B are not assumed to equal B's feelings toward A. A relationship record is created only when a validated event supplies evidence. The initial social metrics use bounded normalized values (0..1); debt is a bounded non-negative domain value and is not a currency balance.

## Event processing
- Each update includes an event ID, idempotency key, world tick, relationship type, evidence category and a small metric-delta set.
- Duplicate requests are ignored; timestamps cannot move backwards for an existing directed edge.
- Per-event deltas and evidence history are bounded to prevent runaway updates and unbounded state growth.
- Relationship edges retain event provenance. A future durable service must write the event and relationship checkpoint atomically and enforce a unique idempotency constraint.
- The pure reducer is deterministic and has no network, database, player, inventory, quest or NOVARA wallet access.

## Behaviour boundaries
- NPC dialogue can suggest a social action but cannot directly alter relationship state; the authoritative world service must validate the underlying witnessed event.
- Relationship values influence dialogue tone, trust and social choices only. They never grant trade permissions, quest completion, item ownership, currency or account access.
- Reciprocity is not automatic. NPCs can interpret the same event differently and hold different memories.
- Evidence should be attributable to a real simulation, player action, authored story or server-validated event. Never accept client-provided metric deltas as authoritative.
- Private memories and relationship state remain server-side. Player-facing dialogue must use visibility and permission filtering.

## Next integration gates
1. Build a server command that derives metric changes from validated event types, rather than accepting arbitrary client deltas.
2. Add event replay, concurrent update and transactional persistence tests.
3. Connect social events to privacy-scoped memories and dialogue context.
4. Add relationship decay and reconciliation only with explicit game-design rules; do not silently reset established bonds.
5. Profile bounded regional simulation before scheduling social interactions for the entire population.
