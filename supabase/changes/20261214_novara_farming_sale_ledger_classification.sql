begin;

-- Separate newly issued shop payouts from player-to-player market transfers.
-- The daily issuance cap must count only farm_shop_sale, never farm_market_sale.
alter table public.novara_farm_token_ledger
  drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger
  add constraint novara_farm_token_ledger_event_type_check
  check (event_type = any (array[
    'farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale',
    'farm_shop_sale','farm_land_upgrade','farm_tool_purchase','farm_tool_repair',
    'farm_animal_purchase','farm_animal_breeding','farm_barn_upgrade',
    'farm_vet_treatment','farm_building_upgrade','farm_fishing_purchase',
    'farm_daily_task_reward'
  ]::text[]));

do $migration$
declare
  v_def text;
  v_old_count integer;
  v_new_count integer;
begin
  v_def:=pg_get_functiondef('public.novara_farm_sell_crop(bigint,text,integer,uuid)'::regprocedure);
  v_old_count:=(length(v_def)-length(replace(v_def,'farm_market_sale','')))/length('farm_market_sale');
  if v_old_count<>2 then
    raise exception 'Expected exactly two farm_market_sale references in direct shop sale RPC; found %',v_old_count;
  end if;
  v_def:=replace(v_def,'farm_market_sale','farm_shop_sale');
  v_new_count:=(length(v_def)-length(replace(v_def,'farm_shop_sale','')))/length('farm_shop_sale');
  if v_new_count<>2 or position('farm_market_sale' in v_def)>0 then
    raise exception 'Direct shop sale ledger classification did not update cleanly';
  end if;
  execute v_def;
end;
$migration$;

commit;
