begin;

-- Record every eligible Level 100 completion in serialized database order.
-- The earliest verified row is the first-place finisher; later rows provide
-- an auditable fallback if an earlier finisher is disqualified.
do $$
begin
  if to_regclass('public.novara_championship_ip_claims') is null
     or to_regprocedure('public.novara_farm_level_from_xp(bigint)') is null then
    raise exception 'Championship IP eligibility and farming XP progression migrations must be applied first.';
  end if;
end;
$$;

create table if not exists public.novara_championship_completions (
  completion_order bigint generated always as identity primary key,
  telegram_user_id bigint not null unique references public.novara_players(telegram_user_id) on delete restrict,
  xp_at_completion bigint not null check (xp_at_completion >= 0),
  completed_at timestamptz not null default clock_timestamp(),
  verification_status text not null default 'pending_manual_review'
    check (verification_status in ('pending_manual_review','verified','disqualified'))
);

alter table public.novara_championship_completions enable row level security;
revoke all on public.novara_championship_completions from public, anon, authenticated;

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

  -- The transaction-scoped lock ensures completion order is assigned serially.
  perform pg_catalog.pg_advisory_xact_lock(7429011001);
  insert into public.novara_championship_completions
    (telegram_user_id, xp_at_completion)
  values (new.telegram_user_id, new.xp)
  on conflict (telegram_user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.novara_championship_record_first_completion() from public, anon, authenticated;

create or replace function public.novara_championship_get_first_verified_completion()
returns jsonb
language sql
stable
security definer
set search_path=''
as $$
  select jsonb_build_object(
    'ok', true,
    'winner', (
      select jsonb_build_object(
        'completionOrder', c.completion_order,
        'telegramUserId', c.telegram_user_id,
        'completedAt', c.completed_at,
        'xpAtCompletion', c.xp_at_completion
      )
      from public.novara_championship_completions c
      where c.verification_status = 'verified'
      order by c.completion_order asc
      limit 1
    )
  );
$$;
revoke all on function public.novara_championship_get_first_verified_completion() from public, anon, authenticated;
grant execute on function public.novara_championship_get_first_verified_completion() to service_role;

drop trigger if exists novara_championship_first_completion_trigger on public.novara_farms;
create trigger novara_championship_first_completion_trigger
after update of xp on public.novara_farms
for each row
when (new.xp is distinct from old.xp)
execute function public.novara_championship_record_first_completion();

commit;
