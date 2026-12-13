begin;
alter table public.novara_farm_token_ledger drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger add constraint novara_farm_token_ledger_event_type_check
 check(event_type = any(array[
  'farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale',
  'farm_land_upgrade','farm_tool_purchase','farm_tool_repair','farm_animal_purchase',
  'farm_animal_breeding','farm_barn_upgrade'
 ]::text[]));
commit;
