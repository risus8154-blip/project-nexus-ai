begin;
alter table public.novara_farm_daily_reward_schedules
 add column if not exists reward_level_1_10 numeric(24,8) not null default 0.11,
 add column if not exists reward_level_11_25 numeric(24,8) not null default 0.15,
 add column if not exists reward_level_26_50 numeric(24,8) not null default 0.19,
 add column if not exists reward_level_51_75 numeric(24,8) not null default 0.23,
 add column if not exists reward_level_76_100 numeric(24,8) not null default 0.27;
alter table public.novara_farm_daily_reward_schedules
 add constraint novara_farm_daily_reward_schedules_amounts_check check (
 reward_level_1_10>0 and reward_level_11_25>0 and reward_level_26_50>0
 and reward_level_51_75>0 and reward_level_76_100>0);
alter table public.novara_farm_token_ledger drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger add constraint novara_farm_token_ledger_event_type_check check (
 event_type=any(array['farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale',
 'farm_land_upgrade','farm_tool_purchase','farm_tool_repair','farm_animal_purchase',
 'farm_animal_breeding','farm_barn_upgrade','farm_vet_treatment','farm_building_upgrade',
 'farm_fishing_purchase','farm_daily_task_reward']::text[]));
create table if not exists public.novara_farm_daily_token_claims (
 telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
 reward_day date not null,
 schedule_version text not null references public.novara_farm_daily_reward_schedules(version) on delete restrict,
 level_at_claim smallint not null check(level_at_claim between 1 and 100),
 reward_amount numeric(24,8) not null check(reward_amount>0),
 action_id uuid not null unique,
 claimed_at timestamptz not null default clock_timestamp(),
 primary key(telegram_user_id,reward_day));
create index if not exists novara_farm_daily_token_claims_schedule_idx
 on public.novara_farm_daily_token_claims(schedule_version,reward_day);
alter table public.novara_farm_daily_token_claims enable row level security;
revoke all on public.novara_farm_daily_token_claims from public,anon,authenticated,service_role;
commit;