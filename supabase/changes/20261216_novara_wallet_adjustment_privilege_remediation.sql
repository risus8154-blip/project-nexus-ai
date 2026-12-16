-- Forward-only privilege remediation for the existing NOVARA Staging wallet adjustment table.
-- Does not recreate, truncate, or modify wallet rows.
-- Do not apply to shared Staging/Production without explicit release approval.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $preflight$
begin
  if to_regclass('public.novara_wallet_balance_adjustments') is null then
    raise exception 'novara_wallet_balance_adjustments is missing; refusing to create or alter an unexpected schema';
  end if;
  if pg_catalog.pg_get_serial_sequence('public.novara_wallet_balance_adjustments','id') is null then
    raise exception 'Expected wallet adjustment identity sequence is missing';
  end if;
end
$preflight$;

alter table public.novara_wallet_balance_adjustments enable row level security;

revoke all on table public.novara_wallet_balance_adjustments from public, anon, authenticated;
revoke all on table public.novara_wallet_balance_adjustments from service_role;
grant select, insert, update, delete on table public.novara_wallet_balance_adjustments to service_role;

revoke all on sequence public.novara_wallet_balance_adjustments_id_seq from public, anon, authenticated;
revoke all on sequence public.novara_wallet_balance_adjustments_id_seq from service_role;
grant usage, select on sequence public.novara_wallet_balance_adjustments_id_seq to service_role;

commit;
