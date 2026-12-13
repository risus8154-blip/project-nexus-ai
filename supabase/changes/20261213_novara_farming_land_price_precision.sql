create or replace function public.novara_farm_get_progression(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_farm public.novara_farms%rowtype; v_level integer; v_need bigint;
  v_used bigint := 0; v_daily numeric(24,8); v_cost numeric(24,8); v_version text;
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
  select max_daily_net_earnings,config_version into v_daily,v_version
  from public.novara_farm_land_economy_config
  where destination_land_level=v_farm.land_level+1 and active=true;
  if v_daily is not null and v_daily > 0 then v_cost := ceil(45*v_daily); end if;
  return jsonb_build_object(
    'ok',true,'xp',v_farm.xp,'xpLevel',v_level,'xpIntoLevel',greatest(0,v_farm.xp-v_used),
    'xpToNextLevel',case when v_level<100 then v_need else 0 end,
    'landLevel',v_farm.land_level,
    'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
    'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
    'landUpgradeConfigured',v_cost is not null and v_version is not null,
    'landUpgradeCost',v_cost::text,'landUpgradeConfigVersion',v_version
  );
end;
$$;
