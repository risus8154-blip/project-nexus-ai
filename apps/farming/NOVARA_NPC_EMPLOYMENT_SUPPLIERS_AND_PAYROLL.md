# NOVARA NPC Employment, Suppliers and Payroll

## Domain systems
- NPC employment contracts carry worker/business identity, role, shift duration, wage in NOVARA, pay-period shift target, active dates, status and optimistic version.
- Shift records track scheduled/started/completed/missed/cancelled state. Completion is evidence, not payment.
- Payroll quotes are derived only from completed shifts and bind to a contract version and expiry. They do not debit a business or credit a worker.
- Supplier orders represent proposed business purchases with integer NOVARA pricing and explicit expiry/version checks. Acceptance is not delivery or settlement.

## World simulation integration
A future business scheduler should read each business's opening hours, worker contracts, NPC daily schedule and settlement conditions. It should produce deterministic shift events and bounded production/supplier tasks. NPCs away from the active region use coarse deterministic catch-up; nearby NPCs receive full movement/animation presentation. Missed shifts must not silently count as completed work.

## Atomic settlement requirements
Before payroll or supplier settlement, the server must re-read business treasury, worker contract, completed shift IDs, supplier inventory and all relevant versions. Validate sufficient funded NOVARA, item provenance, stock, capacity, expiry, permissions, idempotency and concurrency in one atomic transaction. Payroll cannot mint NOVARA; an unfunded business cannot pay wages. Supplier acceptance cannot create or deliver goods.

## Safety and current scope
Pure domain scaffolding and authored Vitest tests only. No live NPC schedule runner, Supabase persistence, inventory/wallet integration, production deployment, migrations, player-data changes, balance changes or secrets are included. Tests have not been executed in this environment.
