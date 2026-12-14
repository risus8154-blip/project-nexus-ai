begin;

-- Never allow a daily token schedule (and therefore a land price schedule)
-- to become active until its net-earnings and task-availability audit is signed.
alter table public.novara_farm_daily_reward_schedules
  add column if not exists economy_verified boolean not null default false,
  add column if not exists economy_audit_version text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_reward_schedule_economy_verified'
      and conrelid='public.novara_farm_daily_reward_schedules'::regclass
  ) then
    alter table public.novara_farm_daily_reward_schedules
      add constraint novara_farm_reward_schedule_economy_verified
      check (
        not active
        or (economy_verified=true and economy_audit_version is not null
            and length(economy_audit_version) between 1 and 64)
      );
  end if;
end;
$$;

comment on column public.novara_farm_daily_reward_schedules.economy_verified is
'Must be true before a schedule can be activated. Requires verified per-level task availability, input costs and non-negative maximum daily net earnings.';
comment on column public.novara_farm_daily_reward_schedules.economy_audit_version is
'Immutable audit identifier for the verified daily task net-earnings calculation used by land upgrade pricing.';

commit;
