insert into public.novara_players(telegram_user_id)
values (9000000001);

insert into public.novara_token_ledger(beneficiary_user_id,amount)
values (9000000001,100);

insert into public.novara_wallet_balance_adjustments(telegram_user_id,adjustment_key,amount)
values (9000000001,'wallet-contract-test',3);

insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
values (9000000001,-2,'farm_seed_purchase','90000000-0000-4000-8000-000000000001');

do $$
declare
  v_wallet_adjustment numeric;
  v_farm_adjustment numeric;
  v_combined_balance numeric;
  v_rls boolean;
begin
  select public.novara_wallet_balance_adjustment(9000000001) into v_wallet_adjustment;
  select public.novara_farm_wallet_adjustment(9000000001) into v_farm_adjustment;
  select coalesce(sum(amount),0)+v_farm_adjustment
    into v_combined_balance
    from public.novara_token_ledger
    where beneficiary_user_id=9000000001;

  if v_wallet_adjustment <> 3 then
    raise exception 'legacy wallet adjustment mismatch: %',v_wallet_adjustment;
  end if;
  if v_farm_adjustment <> 1 then
    raise exception 'combined Farming adjustment mismatch: %',v_farm_adjustment;
  end if;
  if v_combined_balance <> 101 then
    raise exception 'combined NOVARA wallet balance mismatch: %',v_combined_balance;
  end if;

  select c.relrowsecurity into v_rls
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='novara_wallet_balance_adjustments';
  if v_rls is distinct from true then
    raise exception 'wallet adjustment table must have RLS enabled';
  end if;
  if has_table_privilege('anon','public.novara_wallet_balance_adjustments','SELECT')
     or has_table_privilege('authenticated','public.novara_wallet_balance_adjustments','INSERT') then
    raise exception 'public or authenticated role has wallet table access';
  end if;
  if has_table_privilege('service_role','public.novara_wallet_balance_adjustments','TRUNCATE') then
    raise exception 'service_role retains TRUNCATE on wallet adjustment table';
  end if;
  if has_function_privilege('anon','public.novara_farm_wallet_adjustment(bigint)','EXECUTE')
     or has_function_privilege('authenticated','public.novara_wallet_balance_adjustment(bigint)','EXECUTE') then
    raise exception 'untrusted role can execute wallet adjustment RPC';
  end if;
  if not has_function_privilege('service_role','public.novara_farm_wallet_adjustment(bigint)','EXECUTE') then
    raise exception 'service_role cannot execute Farming wallet adjustment RPC';
  end if;
end;
$$;
