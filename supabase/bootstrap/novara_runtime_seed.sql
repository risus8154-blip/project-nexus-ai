-- NOVARA clean-schema runtime seeds.
-- Apply only after the schema-only public snapshot has been restored.
-- These rows are configuration, not player data. No reward schedule or sale cap is activated.
begin;

insert into public.novara_game_economy
  (id, total_supply, game_pool, pool_used, referral_payouts_enabled)
values
  (1, 10000000000, 3000000000, 0, false)
on conflict (id) do nothing;

insert into public.novara_farm_fruit_timing_config
  (crop_id, first_harvest_seconds, regrowth_seconds, active)
values
  ('tomato', 4680, 4680, false),
  ('lemon', 4680, 4680, false),
  ('blueberry', 4680, 4680, false),
  ('orange', 4680, 4680, false),
  ('apple', 4680, 4680, false),
  ('banana', 4680, 4680, false)
on conflict (crop_id) do nothing;

do $bootstrap_assertions$
declare
  v_game public.novara_game_economy%rowtype;
  v_fruit_count integer;
  v_bad_fruit_count integer;
begin
  select * into v_game
    from public.novara_game_economy
   where id = 1;
  if not found
     or v_game.total_supply <> 10000000000
     or v_game.game_pool <> 3000000000
     or v_game.referral_payouts_enabled then
    raise exception 'NOVARA game-economy bootstrap invariant failed';
  end if;

  select count(*)::integer,
         count(*) filter (
           where first_harvest_seconds <> 4680
              or regrowth_seconds <> 4680
              or active
         )::integer
    into v_fruit_count, v_bad_fruit_count
    from public.novara_farm_fruit_timing_config;
  if v_fruit_count <> 6 or v_bad_fruit_count <> 0 then
    raise exception 'Fruit timing bootstrap must contain six 4,680-second inactive configs';
  end if;

  if exists(select 1 from public.novara_farm_daily_reward_schedules)
     or exists(select 1 from public.novara_farm_daily_sale_cap_config)
     or exists(select 1 from public.novara_farm_land_economy_config) then
    raise exception 'Unverified reward, sale-cap or land-economy configuration must remain empty';
  end if;
end
$bootstrap_assertions$;

commit;
