begin;
do $$
declare v_def text; v_old text; v_new text;
begin
 v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
 v_old:='p_crop_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
 v_new:='p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley')';
 if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>2 then raise exception 'Unexpected field crop allow-list count'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_required_level:=case p_crop_id when ''sunflower'' then 1 when ''potato'' then 1 when ''rhubarb'' then 1 when ''pumpkin'' then 2 when ''zucchini'' then 2 when ''carrot'' then 2 when ''cabbage'' then 3 when ''beetroot'' then 4 when ''cauliflower'' then 4 when ''parsnip'' then 5 when ''radish'' then 5 when ''wheat'' then 5 else 100 end;';
 v_new:='v_required_level:=case p_crop_id when ''sunflower'' then 1 when ''potato'' then 1 when ''rhubarb'' then 1 when ''pumpkin'' then 2 when ''zucchini'' then 2 when ''carrot'' then 2 when ''yam'' then 2 when ''cabbage'' then 3 when ''broccoli'' then 3 when ''soybean'' then 3 when ''beetroot'' then 3 when ''pepper'' then 3 when ''cauliflower'' then 4 when ''parsnip'' then 4 when ''eggplant'' then 5 when ''corn'' then 5 when ''onion'' then 5 when ''radish'' then 5 when ''wheat'' then 5 when ''turnip'' then 6 when ''kale'' then 7 when ''artichoke'' then 8 when ''barley'' then 14 else 100 end;';
 if position(v_old in v_def)=0 then raise exception 'XP unlock map not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_cost:=case p_crop_id when ''sunflower'' then 0.01 when ''potato'' then 0.10 when ''rhubarb'' then 0.15 when ''pumpkin'' then 0.20 when ''zucchini'' then 0.20 when ''carrot'' then 0.50 when ''cabbage'' then 1.00 when ''beetroot'' then 2.00 when ''cauliflower'' then 3.00 when ''parsnip'' then 5.00 when ''radish'' then 7.00 when ''wheat'' then 5.00 else 999999 end;';
 v_new:='v_cost:=case p_crop_id when ''sunflower'' then 0.01 when ''potato'' then 0.10 when ''rhubarb'' then 0.15 when ''pumpkin'' then 0.20 when ''zucchini'' then 0.20 when ''carrot'' then 0.50 when ''yam'' then 0.50 when ''cabbage'' then 1.00 when ''broccoli'' then 1.00 when ''soybean'' then 1.50 when ''beetroot'' then 2.00 when ''pepper'' then 2.00 when ''cauliflower'' then 3.00 when ''parsnip'' then 5.00 when ''eggplant'' then 6.00 when ''corn'' then 7.00 when ''onion'' then 7.00 when ''radish'' then 7.00 when ''wheat'' then 5.00 when ''turnip'' then 5.00 when ''kale'' then 7.00 when ''artichoke'' then 7.00 when ''barley'' then 10.00 else 999999 end;';
 if position(v_old in v_def)=0 then raise exception 'Seed cost map not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_grow:=case v_plot.crop_id when ''sunflower'' then 60 when ''potato'' then 300 when ''rhubarb'' then 600 when ''pumpkin'' then 1800 when ''zucchini'' then 1800 when ''carrot'' then 3600 when ''cabbage'' then 7200 when ''beetroot'' then 14400 when ''cauliflower'' then 28800 when ''parsnip'' then 43200 when ''radish'' then 86400 when ''wheat'' then 86400 else 999999 end;';
 v_new:='v_grow:=case v_plot.crop_id when ''sunflower'' then 60 when ''potato'' then 300 when ''rhubarb'' then 600 when ''pumpkin'' then 1800 when ''zucchini'' then 1800 when ''carrot'' then 3600 when ''yam'' then 3600 when ''cabbage'' then 7200 when ''broccoli'' then 7200 when ''soybean'' then 10800 when ''beetroot'' then 14400 when ''pepper'' then 14400 when ''cauliflower'' then 28800 when ''parsnip'' then 43200 when ''eggplant'' then 57600 when ''corn'' then 72000 when ''onion'' then 72000 when ''radish'' then 86400 when ''wheat'' then 86400 when ''turnip'' then 86400 when ''kale'' then 129600 when ''artichoke'' then 129600 when ''barley'' then 172800 else 999999 end;';
 if position(v_old in v_def)=0 then raise exception 'Crop growth timer map not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_harvest:=case when v_plot.crop_id in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'') then 1 else 0 end;';
 v_new:='v_harvest:=case when v_plot.crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then 1 else 0 end;';
 if position(v_old in v_def)=0 then raise exception 'Crop harvest yield map not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_xp:=case v_plot.crop_id when ''carrot'' then 2 when ''sunflower'' then 1 when ''wheat'' then 1 when ''potato'' then 1 when ''rhubarb'' then 1 when ''pumpkin'' then 1 when ''zucchini'' then 1 when ''cabbage'' then 1 when ''beetroot'' then 1 when ''cauliflower'' then 1 when ''parsnip'' then 1 when ''radish'' then 1 else 0 end;';
 v_new:='v_xp:=case v_plot.crop_id when ''carrot'' then 2 else case when v_plot.crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then 1 else 0 end end;';
 if position(v_old in v_def)=0 then raise exception 'Crop XP map not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
 v_old:='p_item_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
 v_new:='p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley')';
 if position(v_old in v_def)=0 then raise exception 'Player market allow-list not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_sell_crop(bigint,text,integer,uuid)'::regprocedure);
 v_old:='p_item_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
 v_new:='p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley')';
 if position(v_old in v_def)=0 then raise exception 'Shop sale allow-list not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='v_price:=case p_item_id when ''sunflower'' then 0.02 when ''potato'' then 0.14 when ''rhubarb'' then 0.24 when ''pumpkin'' then 0.40 when ''zucchini'' then 0.40 when ''carrot'' then 0.80 when ''cabbage'' then 1.50 when ''beetroot'' then 2.80 when ''cauliflower'' then 4.25 when ''parsnip'' then 6.50 when ''radish'' then 9.50 when ''wheat'' then 7.00 else 0 end;';
 v_new:='v_price:=case p_item_id when ''sunflower'' then 0.02 when ''potato'' then 0.14 when ''rhubarb'' then 0.24 when ''pumpkin'' then 0.40 when ''zucchini'' then 0.40 when ''carrot'' then 0.80 when ''yam'' then 0.80 when ''cabbage'' then 1.50 when ''broccoli'' then 1.50 when ''soybean'' then 2.30 when ''beetroot'' then 2.80 when ''pepper'' then 3.00 when ''cauliflower'' then 4.25 when ''parsnip'' then 6.50 when ''eggplant'' then 8.00 when ''corn'' then 9.00 when ''onion'' then 10.00 when ''radish'' then 9.50 when ''wheat'' then 7.00 when ''turnip'' then 8.00 when ''kale'' then 10.00 when ''artichoke'' then 12.00 when ''barley'' then 12.00 else 0 end;';
 if position(v_old in v_def)=0 then raise exception 'Shop sale price map not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$$;

alter table public.novara_farm_plots drop constraint novara_farm_plots_crop_id_check;
alter table public.novara_farm_plots add constraint novara_farm_plots_crop_id_check check(crop_id is null or crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley'));
alter table public.novara_farm_seeds drop constraint novara_farm_seeds_item_id_check;
alter table public.novara_farm_seeds add constraint novara_farm_seeds_item_id_check check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley'));
alter table public.novara_farm_inventory drop constraint novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley'));
alter table public.novara_farm_market_listings drop constraint novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley'));
commit;