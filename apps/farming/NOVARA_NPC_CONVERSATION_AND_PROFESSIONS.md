# NOVARA NPC conversations and professions

## Open-ended conversation
- Conversation input is normalized and length-bounded; context is scoped to one NPC and one player session.
- Facts are filtered by subject and world tick. Expired or future facts are not exposed.
- Memory selection is bounded and scoped to the NPC owner.
- The conversation runtime prepares evidence and permitted intent IDs. It does not claim to generate an intelligent free-form answer by itself; an authored dialogue layer or approved language model may phrase a response from this packet.
- Intent allowlisting is server supplied. Player text cannot manufacture a trade, quest, work order or service permission.
- Dialogue never writes currency, inventory, quest, relationship or account state.

## Professions and work
- Profession definitions bind skills, work activities, durations and concurrency limits.
- NPC work orders require matching identity/profession and sufficient skill.
- Work progresses deterministically from trusted world ticks.
- Completion only marks an order as submitted. Approval and reward settlement require a separate server-authorized transaction with stock, item, budget, price, idempotency and anti-duplication checks.
- NPC labour cannot mint NOVARA or items and cannot bypass the shared economy.

## Scale and persistence
- These are pure domain reducers and bounded context builders, not a live 90,000-NPC tick service.
- A future server implementation must use atomic event/checkpoint writes, optimistic versions or serializable transactions, durable idempotency constraints, and region-based simulation budgets.
- Do not run an LLM per NPC tick. Use authored facts, deterministic state transitions and bounded dialogue requests only when a player interacts.
- No Supabase schema, RLS, production Worker, player records or live balances are changed by this batch.
