begin;

-- Fish are ordinary inventory goods and may be traded for NOVARA on the
-- existing player market. No new currency or direct client-side settlement.
alter table public.novara_farm_market_listings
 drop constraint if exists novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings
 add constraint novara_farm_market_listings_item_id_check
 check (item_id in (
  'sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley',
  'tomato','lemon','blueberry','orange','apple','banana',
  'wood','stone','fiber','plank','stone_brick','rope','sturdy_crate',
  'egg','milk','wool','animal_feed',
  'silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi'
 ));

do $fish_market$
declare
 v_definition text;
 v_old text := $old$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool')$old$;
 v_new text := $new$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed','silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi')$new$;
begin
 v_definition := pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
 if position(v_new in v_definition)>0 then
  -- Already applied (for example, when restoring a schema snapshot newer than this migration).
  null;
 elsif position(v_old in v_definition)=0 then
  raise exception 'Expected current farm market item allow-list was not found; aborting safely.';
 else
  execute replace(v_definition,v_old,v_new);
 end if;
end;
$fish_market$;

commit;
