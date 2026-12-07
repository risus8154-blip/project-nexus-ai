-- Tighten the server paper-trading RPCs: authenticated callers run as invokers,
-- with table grants limited to the columns and owner-scoped RLS policies needed.
revoke all on public.paper_accounts from anon, authenticated;
grant select, insert on public.paper_accounts to authenticated;
grant update (updated_at) on public.paper_accounts to authenticated;

drop policy if exists "Users can create own paper accounts" on public.paper_accounts;
create policy "Users can create own paper accounts"
  on public.paper_accounts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and initial_balance = 10000
    and cash_balance = 10000
    and currency = 'USD'
    and status = 'active'
  );
drop policy if exists "Users can lock own paper accounts" on public.paper_accounts;
create policy "Users can lock own paper accounts"
  on public.paper_accounts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.paper_bot_settings from anon, authenticated;
grant select, insert on public.paper_bot_settings to authenticated;
grant update (market_id, enabled, user_paused, status, last_processed_open_time, last_error, updated_at)
  on public.paper_bot_settings to authenticated;

drop policy if exists "Users can create own paper bot settings" on public.paper_bot_settings;
create policy "Users can create own paper bot settings"
  on public.paper_bot_settings for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
    and exists (
      select 1
      from public.exchange_markets m
      join public.exchanges e on e.id = m.exchange_id
      where m.id = paper_bot_settings.market_id
        and e.code = 'binance'
        and m.market_type = 'spot'
        and m.is_active = true
        and e.is_enabled = true
        and e.supports_spot = true
    )
  );
drop policy if exists "Users can update own paper bot settings" on public.paper_bot_settings;
create policy "Users can update own paper bot settings"
  on public.paper_bot_settings for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
    and exists (
      select 1
      from public.exchange_markets m
      join public.exchanges e on e.id = m.exchange_id
      where m.id = paper_bot_settings.market_id
        and e.code = 'binance'
        and m.market_type = 'spot'
        and m.is_active = true
        and e.is_enabled = true
        and e.supports_spot = true
    )
  );

revoke all on public.paper_bot_events from anon, authenticated;
grant select on public.paper_bot_events to authenticated;
revoke all on public.paper_runner_status from anon, authenticated;
grant select on public.paper_runner_status to authenticated;

alter function public.create_nexus_paper_account() security invoker;
alter function public.set_nexus_paper_bot(uuid, boolean, text) security invoker;
revoke all on function public.create_nexus_paper_account() from public, anon;
revoke all on function public.set_nexus_paper_bot(uuid, boolean, text) from public, anon;
grant execute on function public.create_nexus_paper_account() to authenticated;
grant execute on function public.set_nexus_paper_bot(uuid, boolean, text) to authenticated;
