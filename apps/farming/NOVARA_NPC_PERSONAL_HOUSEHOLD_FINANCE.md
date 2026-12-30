# NOVARA NPC Personal and Household Finance

This domain batch models individual NPC income/expenses and household budget pressure.

- Personal ledger evidence is scoped to the NPC owner and validated against a trusted world clock.
- Expense proposals check unreserved funds, duplicate posted references, expiry and finance snapshot versions.
- Household budgets estimate food, housing, care and education needs against available daily income and classify stable/strained/critical pressure.
- All outputs are proposals or assessments. No NOVARA is debited/credited, no item is created, and no household inventory is changed.
- A future settlement service must atomically re-read authoritative NPC treasury, household membership, ledger references, reservations, permissions and versions; apply idempotency and commit all linked entries together.
- Family members are not automatically liable for one another's expenses. Shared household payment requires an explicit server-authorized payer/consent rule.

Not connected to live wallets, Supabase, Workers or Unreal actors. Tests are authored but not executed in this environment.
