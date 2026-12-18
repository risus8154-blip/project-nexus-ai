begin;

-- Make land recovery duration an audited, versioned input instead of a hidden
-- 45-day constant. The 90-day default applies only to future config rows;
-- this migration activates no land price or reward schedule.
alter table public.novara_farm_land_economy_config
  add column if not exists recovery_days integer not null default 90;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_land_recovery_days_range'
      and conrelid='public.novara_farm_land_economy_config'::regclass
  ) then
    alter table public.novara_farm_land_economy_config
      add constraint novara_farm_land_recovery_days_range
      check (recovery_days between 45 and 3650);
  end if;
end;
$constraint$;

comment on column public.novara_farm_land_economy_config.recovery_days is
'Audited recovery horizon in UTC days used to calculate destination land price as ceil(recovery_days * max_daily_net_earnings). Default 90; allowed range 45-3650. Does not activate a config row.';

do $functions$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_upgrade_land(bigint,uuid)'::regprocedure);

  v_old:='v_daily numeric(24,8); v_version text; v_cost numeric(24,8);';
  v_new:='v_daily numeric(24,8); v_version text; v_recovery_days integer; v_cost numeric(24,8);';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade declaration anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='select c.max_daily_net_earnings,c.config_version into v_daily,v_version';
  v_new:='select c.max_daily_net_earnings,c.config_version,c.recovery_days into v_daily,v_version,v_recovery_days';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade config select anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='v_cost:=ceil(45*v_daily);';
  v_new:='v_cost:=ceil(v_recovery_days*v_daily);';
  if position(v_old in v_def)=0 then
    raise exception 'Land upgrade price anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;

  v_def:=pg_get_functiondef('public.novara_farm_get_progression(bigint)'::regprocedure);

  v_old:='v_daily numeric(24,8);';
  v_new:='v_daily numeric(24,8); v_recovery_days integer;';
  if position(v_old in v_def)=0 then
    raise exception 'Progression declaration anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='select c.max_daily_net_earnings,c.config_version';
  v_new:='select c.max_daily_net_earnings,c.config_version,c.recovery_days';
  if position(v_old in v_def)=0 then
    raise exception 'Progression config select anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='into v_daily,v_version';
  v_new:='into v_daily,v_version,v_recovery_days';
  if position(v_old in v_def)=0 then
    raise exception 'Progression config target anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='v_cost:=ceil(45*v_daily);';
  v_new:='v_cost:=ceil(v_recovery_days*v_daily);';
  if position(v_old in v_def)=0 then
    raise exception 'Progression price anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:=$json
  if position(v_old in v_def)=0 then
    raise exception 'Progression JSON anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end;
$functions$;

commit;
landUpgradeCost',v_cost::text,$json$;
  v_new:=$json
  if position(v_old in v_def)=0 then
    raise exception 'Progression JSON anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end;
$functions$;

commit;
landUpgradeCost',v_cost::text,
  'landUpgradeRecoveryDays',v_recovery_days,$json$;
  if position(v_old in v_def)=0 then
    raise exception 'Progression JSON anchor changed; refusing recovery-horizon patch';
  end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end;
$functions$;

commit;
