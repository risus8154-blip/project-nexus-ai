begin;

-- Cover the foreign-key lookup paths flagged by Supabase Performance Advisor.
-- These indexes do not change row visibility, write permissions, or game logic.
create index if not exists novara_farm_animals_mother_id_idx
  on public.novara_farm_animals (mother_id)
  where mother_id is not null;

create index if not exists novara_farm_animals_father_id_idx
  on public.novara_farm_animals (father_id)
  where father_id is not null;

create index if not exists novara_farm_cook_actions_telegram_user_id_idx
  on public.novara_farm_cook_actions (telegram_user_id);

create index if not exists novara_farm_fishing_actions_telegram_user_id_idx
  on public.novara_farm_fishing_actions (telegram_user_id);

commit;
