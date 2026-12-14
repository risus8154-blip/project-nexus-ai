begin;

-- The first verified, IP-eligible player to reach server-calculated Level 100
-- is recorded once. This is a winner record only; it never transfers or mints funds.
do $$
begin
  if to_regclass('public.novara_championship_ip_claims') is null
     or to_regprocedure('public.novara_farm_level_from_xp(bigint)') is null then
    raise exception 'Championship IP eligibility and farming XP progression migrations must be applied first.';
  end if;
end;
$$;

create table if not exists public.novara_championship_first_completion (
  winner_slot smallint primary key default 1 check (winner_slot = 1),
  telegram_user_id bigint not null unique references public.novara_players(telegram_user_id) on delete restrict,
  xp_at_completion bigint not null check (xp_at_completion >= 0),
  completed_at timestamptz not null default clock_timestamp(),
  verification_status text not null default 'pending_manual_review'
    check (verification_status in ('pending_manual_review','verified','disqualified'))
);

alter table public.novara_championship_first_completion enable row level security;
revoke all on public.novara_championship_first_completion from public, anon, authenticated;

create or replace function public.novara_championship_record_first_completion()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if new.xp is null or public.novara_farm_level_from_xp(new.xp) < 100 then
    return new;
  end if;

  if not exists (
    select 1
    from public.novara_championship_ip_claims c
    join public.novara_players p using (telegram_user_id)
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where c.telegram_user_id = new.telegram_user_id
      and p.status = 'active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return new;
  end if;

  -- A singleton primary key serializes simultaneous first-completion attempts.
  -- The database transaction that inserts this row wins; no client timestamp is trusted.
  insert into public.novara_championship_first_completion
    (winner_slot, telegram_user_id, xp_at_completion)
  values (1, new.telegram_user_id, new.xp)
  on conflict (winner_slot) do nothing;

  return new;
end;
$$;

revoke all on function public.novara_championship_record_first_completion() from public, anon, authenticated;

drop trigger if exists novara_championship_first_completion_trigger on public.novara_farms;
create trigger novara_championship_first_completion_trigger
after update of xp on public.novara_farms
for each row
when (new.xp is distinct from old.xp)
execute function public.novara_championship_record_first_completion();

commit;
