begin;

-- One first-verified Telegram account per public IP may claim championship eligibility.
-- Raw IP addresses are never stored. The Worker supplies a keyed HMAC digest.
create table if not exists public.novara_championship_ip_claims (
  telegram_user_id bigint primary key,
  ip_digest text not null unique check (ip_digest ~ '^[a-f0-9]{64}$'),
  claimed_at timestamptz not null default clock_timestamp()
);
alter table public.novara_championship_ip_claims enable row level security;
revoke all on public.novara_championship_ip_claims from public, anon, authenticated;

create or replace function public.novara_championship_claim_ip(
  p_telegram_user_id bigint,
  p_ip_digest text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_existing public.novara_championship_ip_claims%rowtype;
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
    return jsonb_build_object(
      'ok',true,
      'eligible',true,
      'code','already_claimed',
      'claimedAt',v_existing.claimed_at
    );
  end if;

  insert into public.novara_championship_ip_claims(telegram_user_id,ip_digest)
  values(p_telegram_user_id,p_ip_digest)
  on conflict do nothing;

  select * into v_existing
    from public.novara_championship_ip_claims
    where telegram_user_id=p_telegram_user_id;
  if found then
    return jsonb_build_object('ok',true,'eligible',true,'code','eligible_first_claim','claimedAt',v_existing.claimed_at);
  end if;

  return jsonb_build_object('ok',true,'eligible',false,'code','ip_already_claimed');
end;
$$;

revoke all on function public.novara_championship_claim_ip(bigint,text) from public, anon, authenticated;
grant execute on function public.novara_championship_claim_ip(bigint,text) to service_role;

commit;
