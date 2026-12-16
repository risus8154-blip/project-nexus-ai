begin;

create table if not exists public.novara_farm_xp_daily (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  xp_day date not null,
  xp_awarded smallint not null default 0 check (xp_awarded between 0 and 25),
  updated_at timestamptz not null default now(),
  primary key (telegram_user_id, xp_day)
);
create index if not exists novara_farm_xp_daily_day_idx
  on public.novara_farm_xp_daily(xp_day);
alter table public.novara_farm_xp_daily enable row level security;
revoke all on public.novara_farm_xp_daily from public, anon, authenticated;

create or replace function public.novara_farm_award_xp(
  p_telegram_user_id bigint,
  p_requested_xp integer
) returns integer
language plpgsql security definer set search_path=''
as $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_used integer;
  v_award integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
    or p_requested_xp is null or p_requested_xp not between 1 and 25 then
    return 0;
  end if;

  insert into public.novara_farm_xp_daily(telegram_user_id, xp_day, xp_awarded)
    values(p_telegram_user_id, v_day, 0)
    on conflict(telegram_user_id, xp_day) do nothing;

  select xp_awarded into v_used
    from public.novara_farm_xp_daily
    where telegram_user_id=p_telegram_user_id and xp_day=v_day
    for update;

  v_award := least(p_requested_xp, greatest(0, 25-v_used));
  if v_award > 0 then
    update public.novara_farm_xp_daily
      set xp_awarded=xp_awarded+v_award, updated_at=clock_timestamp()
      where telegram_user_id=p_telegram_user_id and xp_day=v_day;
    update public.novara_farms
      set xp=xp+v_award, updated_at=clock_timestamp()
      where telegram_user_id=p_telegram_user_id;
  end if;
  return v_award;
end;
$$;

revoke all on function public.novara_farm_award_xp(bigint,integer) from public, anon, authenticated;
grant execute on function public.novara_farm_award_xp(bigint,integer) to service_role;

-- Route every current crop XP award through the same per-player UTC daily cap.
do $$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  v_definition := pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);

  v_old := 'update public.novara_farms set xp=xp+1,updated_at=v_now where telegram_user_id=p_telegram_user_id;';
  if position(v_old in v_definition)=0 then
    raise exception 'Could not locate plant/water XP awards; aborting safely.';
  end if;
  v_definition := replace(v_definition, v_old,
    'perform public.novara_farm_award_xp(p_telegram_user_id,1);');

  v_old := 'update public.novara_farms set xp=xp+v_xp,updated_at=v_now where telegram_user_id=p_telegram_user_id;';
  if position(v_old in v_definition)=0 then
    raise exception 'Could not locate harvest XP award; aborting safely.';
  end if;
  v_definition := replace(v_definition, v_old,
    'perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);');

  execute v_definition;
end;
$$;

create or replace function public.novara_farm_get_progression(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_farm public.novara_farms%rowtype;
  v_level integer;
  v_need bigint;
  v_used bigint := 0;
  v_daily numeric(24,8);
  v_cost numeric(24,8);
  v_version text;
  v_today_xp integer := 0;
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id;
  if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;

  v_level := public.novara_farm_level_from_xp(v_farm.xp);
  if v_level < 100 then
    v_need := public.novara_farm_xp_required(v_level);
    select coalesce(sum(public.novara_farm_xp_required(n)),0) into v_used
      from generate_series(1,v_level-1) n;
  end if;

  select coalesce(xp_awarded,0) into v_today_xp
    from public.novara_farm_xp_daily
    where telegram_user_id=p_telegram_user_id and xp_day=v_today;

  select max_daily_net_earnings,config_version into v_daily,v_version
    from public.novara_farm_land_economy_config
    where destination_land_level=v_farm.land_level+1 and active=true;

  if v_daily is not null and v_daily > 0 then v_cost := ceil(45*v_daily); end if;

  return jsonb_build_object(
    'ok',true,
    'xp',v_farm.xp,
    'xpLevel',v_level,
    'xpIntoLevel',greatest(0,v_farm.xp-v_used),
    'xpToNextLevel',case when v_level<100 then v_need else 0 end,
    'xpDailyCap',25,
    'xpEarnedToday',coalesce(v_today_xp,0),
    'xpRemainingToday',greatest(0,25-coalesce(v_today_xp,0)),
    'landLevel',v_farm.land_level,
    'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
    'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
    'landUpgradeConfigured',v_cost is not null and v_version is not null,
    'landUpgradeCost',v_cost::text,
    'landUpgradeConfigVersion',v_version
  );
end;
$$;

revoke all on function public.novara_farm_get_progression(bigint) from public, anon, authenticated;
grant execute on function public.novara_farm_get_progression(bigint) to service_role;

commit;
