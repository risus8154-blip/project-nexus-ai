begin;

-- Land prices are fixed by destination level and identical for every player.
-- They are not derived from personal profit, task rewards, or a recovery period.
alter table public.novara_farm_land_economy_config
  add column if not exists fixed_upgrade_cost numeric(24,8);

alter table public.novara_farm_land_economy_config
  alter column max_daily_net_earnings drop not null;

alter table public.novara_farm_land_economy_config
  drop constraint if exists novara_farm_land_economy_config_max_daily_net_earnings_check,
  drop constraint if exists novara_farm_land_config_reward_schedule_fk,
  drop constraint if exists novara_farm_land_config_active_schedule_required;

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_land_fixed_cost_positive'
      and conrelid='public.novara_farm_land_economy_config'::regclass
  ) then
    alter table public.novara_farm_land_economy_config
      add constraint novara_farm_land_fixed_cost_positive
      check (fixed_upgrade_cost is null or fixed_upgrade_cost > 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_land_active_fixed_cost_required'
      and conrelid='public.novara_farm_land_economy_config'::regclass
  ) then
    alter table public.novara_farm_land_economy_config
      add constraint novara_farm_land_active_fixed_cost_required
      check (not active or fixed_upgrade_cost is not null);
  end if;
end;
$constraints$;

comment on column public.novara_farm_land_economy_config.fixed_upgrade_cost is
'Server-owned fixed NOVARA price for this destination land level. The same value applies to every player; it is independent of individual profit, loss, inventory, task rewards, and recovery periods.';

do $functions$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_upgrade_land(bigint,uuid)'::regprocedure);

  v_old:='v_daily numeric(24,8); v_version text; v_cost numeric(24,8);';
  v_new:='v_version text; v_cost numeric(24,8);';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade declaration anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:=$anchor$select c.max_daily_net_earnings,c.config_version
    into v_daily,v_version
  from public.novara_farm_land_economy_config c
  join public.novara_farm_daily_reward_schedules s
    on s.version=c.reward_schedule_version
   and s.active=true
   and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp())
  where c.destination_land_level=v_next and c.active=true;$anchor$;
  v_new:=$anchor$select c.fixed_upgrade_cost,c.config_version
    into v_cost,v_version
  from public.novara_farm_land_economy_config c
  where c.destination_land_level=v_next and c.active=true;$anchor$;
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade config lookup anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='if v_daily is null or v_daily<=0 or v_version is null then';
  v_new:='if v_cost is null or v_cost<=0 or v_version is null then';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade fail-closed anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='v_cost:=ceil(45*v_daily);';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade recovery formula anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,'v_cost:=ceil(45*v_daily);','');

  execute v_def;

  v_def:=pg_get_functiondef('public.novara_farm_get_progression(bigint)'::regprocedure);

  v_old:='v_used bigint := 0; v_daily numeric(24,8); v_cost numeric(24,8); v_version text;';
  v_new:='v_used bigint := 0; v_cost numeric(24,8); v_version text;';
  if position(v_old in v_def)=0 then
    raise exception 'Progression declaration anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:=$anchor$select c.max_daily_net_earnings,c.config_version
    into v_daily,v_version
  from public.novara_farm_land_economy_config c
  join public.novara_farm_daily_reward_schedules s
    on s.version=c.reward_schedule_version
   and s.active=true
   and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp())
  where c.destination_land_level=v_farm.land_level+1 and c.active=true;$anchor$;
  v_new:=$anchor$select c.fixed_upgrade_cost,c.config_version
    into v_cost,v_version
  from public.novara_farm_land_economy_config c
  where c.destination_land_level=v_farm.land_level+1 and c.active=true;$anchor$;
  if position(v_old in v_def)=0 then
    raise exception 'Progression config lookup anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:=$anchor$if v_daily is not null and v_daily > 0 and v_version is not null then
    v_cost := ceil(45*v_daily);
  end if;$anchor$;
  if position(v_old in v_def)=0 then
    raise exception 'Progression recovery formula anchor changed; refusing fixed-price patch';
  end if;
  v_def:=replace(v_def,'if v_daily is not null and v_daily > 0 and v_version is not null then
    v_cost := ceil(45*v_daily);
  end if;','');

  v_old:=$anchor$'landUpgradeCost',v_cost::text,
    'landUpgradeConfigVersion',v_version$anchor$;
  if position(v_old in v_def)=0 then
    raise exception 'Progression fixed-cost JSON anchor changed; refusing fixed-price patch';
  end if;

  execute v_def;
end;
$functions$;

commit;
