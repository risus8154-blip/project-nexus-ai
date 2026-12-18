# NOVARA Staging authenticated load verification

This marker records the Staging-only verification run against the latest merged main code.

- Scope: isolated Staging Worker and Staging Supabase only.
- Tests: authenticated Farming access gate, eligible Farming state reads, Farming gameplay mutations, and 12-pair marketplace purchase/settlement.
- Disposable test identities and temporary tagged balances must be cleaned up by the workflow.
- Production Worker, Production database, Mining rewards, wallet, referrals, shared reward pool, and daily crop-sale cap are out of scope.
