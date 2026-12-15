-- NOVARA 1v1 Ludo schema preservation guard.
-- The preceding 20261212 migrations create the current 1v1 Ludo match,
-- wallet-ledger, eligibility, queue, and turn-timeout implementation.
-- Do not drop these objects: the active product plan retains 1v1 Ludo.
-- Gameplay remains unavailable unless the Worker routes and release gates
-- explicitly enable it. Keeping the schema does not enable gameplay.
--
-- This migration intentionally performs no destructive DDL. A future,
-- separately reviewed retirement migration must only target a confirmed
-- obsolete schema generation and must not remove the current 1v1 objects.
begin;
comment on table public.novara_ludo_matches is
  'NOVARA 1v1 Ludo match schema retained for the planned 1/3/5 NOVARA entry game; gameplay activation is controlled separately.';
comment on table public.novara_ludo_wallet_ledger is
  'NOVARA 1v1 Ludo match accounting ledger; retain for auditability and future approved gameplay activation.';
commit;
