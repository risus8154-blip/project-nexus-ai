begin;
do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  v_old:='p_crop_id not in (''sunflower'',''wheat'',''potato'',''carrot'')';
  v_new:='p_crop_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>2 then raise exception 'Unexpected field crop allow-list count in farm action'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='v_cost:=case p_crop_id when ''sunflower'' then 0.01 when ''potato'' then 0.10 when ''carrot'' then 0.50 when ''wheat'' then 5.00 else 999999 end;';
  v_new:='v_cost:=case p_crop_id when ''sunflower'' then 0.01 when ''potato'' then 0.10 when ''rhubarb'' then 0.15 when ''pumpkin'' then 0.20 when ''zucchini'' then 0.20 when ''carrot'' then 0.50 when ''cabbage'' then 1.00 when ''beetroot'' then 2.00 when ''cauliflower'' then 3.00 when ''parsnip'' then 5.00 when ''radish'' then 7.00 when ''wheat'' then 5.00 else 999999 end;';
  if position(v_old in v_def)=0 then raise exception 'Seed price rule not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='v_grow:=case v_plot.crop_id when ''sunflower'' then 60 when ''potato'' then 300 when ''carrot'' then 3600 when ''wheat'' then 86400 else 999999 end;';
  v_new:='v_grow:=case v_plot.crop_id when ''sunflower'' then 60 when ''potato'' then 300 when ''rhubarb'' then 600 when ''pumpkin'' then 1800 when ''zucchini'' then 1800 when ''carrot'' then 3600 when ''cabbage'' then 7200 when ''beetroot'' then 14400 when ''cauliflower'' then 28800 when ''parsnip'' then 43200 when ''radish'' then 86400 when ''wheat'' then 86400 else 999999 end;';
  if position(v_old in v_def)=0 then raise exception 'Growth timer rule not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='v_harvest:=case when v_plot.crop_id in (''sunflower'',''potato'',''carrot'',''wheat'') then 1 else 0 end;';
  v_new:='v_harvest:=case when v_plot.crop_id in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'') then 1 else 0 end;';
  if position(v_old in v_def)=0 then raise exception 'Harvest yield rule not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='v_xp:=case v_plot.crop_id when ''sunflower'' then 1 when ''wheat'' then 1 when ''potato'' then 1 when ''carrot'' then 2 when ''tomato'' then 2 else 0 end;';
  v_new:='v_xp:=case v_plot.crop_id when ''carrot'' then 2 when ''sunflower'' then 1 when ''wheat'' then 1 when ''potato'' then 1 when ''rhubarb'' then 1 when ''pumpkin'' then 1 when ''zucchini'' then 1 when ''cabbage'' then 1 when ''beetroot'' then 1 when ''cauliflower'' then 1 when ''parsnip'' then 1 when ''radish'' then 1 else 0 end;';
  if position(v_old in v_def)=0 then raise exception 'Harvest XP rule not found'; end if;
  execute replace(v_def,v_old,v_new);

  v_def:=pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
  v_old:='p_item_id not in (''sunflower'',''wheat'',''potato'',''carrot'',''tomato'')';
  v_new:='p_item_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
  if position(v_old in v_def)=0 then raise exception 'Player market crop allow-list not found'; end if;
  execute replace(v_def,v_old,v_new);

  v_def:=pg_get_functiondef('public.novara_farm_sell_crop(bigint,text,integer,uuid)'::regprocedure);
  v_old:='p_item_id not in (''sunflower'',''potato'',''carrot'',''wheat'')';
  v_new:='p_item_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'')';
  if position(v_old in v_def)=0 then raise exception 'Fixed shop crop allow-list not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='v_price:=case p_item_id when ''sunflower'' then 0.02 when ''potato'' then 0.14 when ''carrot'' then 0.80 when ''wheat'' then 7.00 else 0 end;';
  v_new:='v_price:=case p_item_id when ''sunflower'' then 0.02 when ''potato'' then 0.14 when ''rhubarb'' then 0.24 when ''pumpkin'' then 0.40 when ''zucchini'' then 0.40 when ''carrot'' then 0.80 when ''cabbage'' then 1.50 when ''beetroot'' then 2.80 when ''cauliflower'' then 4.25 when ''parsnip'' then 6.50 when ''radish'' then 9.50 when ''wheat'' then 7.00 else 0 end;';
  if position(v_old in v_def)=0 then raise exception 'Fixed shop price map not found'; end if;
  execute replace(v_def,v_old,v_new);
end;
$$;

alter table public.novara_farm_plots drop constraint novara_farm_plots_crop_id_check;
alter table public.novara_farm_plots add constraint novara_farm_plots_crop_id_check
  check (crop_id is null or crop_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','cabbage','beetroot','cauliflower','parsnip','radish','wheat'));
alter table public.novara_farm_seeds drop constraint novara_farm_seeds_item_id_check;
alter table public.novara_farm_seeds add constraint novara_farm_seeds_item_id_check
  check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','cabbage','beetroot','cauliflower','parsnip','radish','wheat'));
alter table public.novara_farm_inventory drop constraint novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
  check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','cabbage','beetroot','cauliflower','parsnip','radish','wheat'));
alter table public.novara_farm_market_listings drop constraint novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check
  check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','cabbage','beetroot','cauliflower','parsnip','radish','wheat'));
commit;