-- Retire NOVARA Ludo gameplay without losing historical wallet accounting.
-- Open/waiting matches are refunded exactly once before gameplay RPCs are removed.
begin;

do $$
begin
  if to_regclass('public.novara_ludo_matches') is not null
     and to_regclass('public.novara_ludo_wallet_ledger') is not null then
    insert into public.novara_ludo_wallet_ledger
      (match_id, telegram_user_id, event_type, delta)
    select
      m.id,
      l.telegram_user_id,
      'refund',
      (-sum(l.delta))::numeric(24,8)
    from public.novara_ludo_matches m
    join public.novara_ludo_wallet_ledger l on l.match_id = m.id
    where m.status in ('waiting', 'active')
    group by m.id, l.telegram_user_id
    having sum(l.delta) < 0
    on conflict (match_id, telegram_user_id, event_type) do nothing;

    update public.novara_ludo_matches
       set status = 'cancelled',
           cancel_reason = 'retired_by_product_decision',
           updated_at = now()
     where status in ('waiting', 'active');
  end if;
end
$$;

-- Remove every Ludo gameplay RPC. Keep only the legacy wallet adjustment
-- reader because it is still included in player balance calculations.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname like 'novara_ludo_%'
       and p.proname <> 'novara_ludo_wallet_adjustment'
  loop
    execute format(
      'revoke all on function %s from public, anon, authenticated, service_role',
      fn.signature
    );
    execute format('drop function %s', fn.signature);
  end loop;
end
$$;

-- Preserve match and ledger tables as private historical records. They are
-- intentionally not dropped until a separate wallet-history migration exists.
alter table if exists public.novara_ludo_matches enable row level security;
alter table if exists public.novara_ludo_wallet_ledger enable row level security;
revoke all on table public.novara_ludo_matches from public, anon, authenticated;
revoke all on table public.novara_ludo_wallet_ledger from public, anon, authenticated;

commit;
