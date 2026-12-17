begin;

-- Close the race where a player reaches Level 100 before claiming championship
-- IP eligibility. Both the XP trigger and the later IP-claim path call this
-- single idempotent recorder, so completion order is assigned exactly once.
create or replace function public.novara_championship_record_eligible_completion(
  p_telegram_user_id bigint,
  p_xp bigint
) returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_xp is null
     or public.novara_farm_level_from_xp(p_xp) < 100 then
    return;
  end if;

  if not exists (
    select 1
    from public.novara_championship_ip_claims c
    join public.novara_players p using (telegram_user_id)
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where c.telegram_user_id = p_telegram_user_id
      and p.status = 'active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return;
  end if;

  -- One global transaction lock gives all eligible completions a serial order.
  perform pg_catalog.pg_advisory_xact_lock(7429011001);
  insert into public.novara_championship_completions
    (telegram_user_id, xp_at_completion)
  values (p_telegram_user_id, p_xp)
  on conflict (telegram_user_id) do nothing;
end;
$$;

revoke all on function public.novara_championship_record_eligible_completion(bigint,bigint)
  from public, anon, authenticated;

create or replace function public.novara_championship_record_first_completion()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  perform public.novara_championship_record_eligible_completion(new.telegram_user_id, new.xp);
  return new;
end;
$$;
revoke all on function public.novara_championship_record_first_completion()
  from public, anon, authenticated;

-- Replace the IP claim function without changing its privacy or eligibility
-- contract. If the player is already Level 100, record them immediately.
create or replace function public.novara_championship_claim_ip(
  p_telegram_user_id bigint,
  p_ip_digest text
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_existing public.novara_championship_ip_claims%rowtype;
  v_xp bigint;
  v_was_existing boolean := false;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_ip_digest is null or p_ip_digest !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok',false,'eligible',false,'code','invalid_ip_claim');
  end if;

  if not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null and b.revoked_at is null
  ) then
    return jsonb_build_object('ok',false,'eligible',false,'code','player_not_eligible');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select * into v_existing
    from public.novara_championship_ip_claims
    where telegram_user_id=p_telegram_user_id;

  if found then
    v_was_existing := true;
  else
    insert into public.novara_championship_ip_claims(telegram_user_id,ip_digest)
    values(p_telegram_user_id,p_ip_digest)
    on conflict do nothing;

    select * into v_existing
      from public.novara_championship_ip_claims
      where telegram_user_id=p_telegram_user_id;
  end if;

  if found then
    select f.xp into v_xp
      from public.novara_farms f
      where f.telegram_user_id=p_telegram_user_id;
    if v_xp is not null then
      perform public.novara_championship_record_eligible_completion(p_telegram_user_id,v_xp);
    end if;

    return jsonb_build_object(
      'ok',true,
      'eligible',true,
      'code',case when v_was_existing then 'already_claimed' else 'eligible_first_claim' end,
      'claimedAt',v_existing.claimed_at
    );
  end if;

  return jsonb_build_object('ok',true,'eligible',false,'code','ip_already_claimed');
end;
$$;

revoke all on function public.novara_championship_claim_ip(bigint,text)
  from public, anon, authenticated;
grant execute on function public.novara_championship_claim_ip(bigint,text) to service_role;

commit;
