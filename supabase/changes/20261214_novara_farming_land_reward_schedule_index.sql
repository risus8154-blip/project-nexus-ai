begin;
create index if not exists novara_farm_land_economy_reward_schedule_version_idx
  on public.novara_farm_land_economy_config (reward_schedule_version)
  where reward_schedule_version is not null;
commit;
