begin;
do $$
declare
  v_definition text;
  v_old_growth text := 'v_grow:=case when v_plot.crop_id in (''sunflower'',''wheat'',''potato'',''carrot'',''tomato'') then 24 else 999999 end;';
  v_new_growth text := 'v_grow:=case v_plot.crop_id when ''sunflower'' then 60 when ''potato'' then 300 when ''carrot'' then 3600 when ''wheat'' then 86400 else 999999 end;';
  v_old_cost text := 'v_cost:=case p_crop_id when ''sunflower'' then 3 when ''wheat'' then 2 when ''potato'' then 2 when ''carrot'' then 4 else 5 end;';
  v_new_cost text := 'v_cost:=case p_crop_id when ''sunflower'' then 0.01 when ''potato'' then 0.10 when ''carrot'' then 0.50 when ''wheat'' then 5.00 else 999999 end;';
  v_old_harvest text := 'v_harvest:=case v_plot.crop_id when ''sunflower'' then 2 when ''wheat'' then 3 when ''potato'' then 2 when ''carrot'' then 2 when ''tomato'' then 3 else 0 end;';
  v_new_harvest text := 'v_harvest:=case when v_plot.crop_id in (''sunflower'',''potato'',''carrot'',''wheat'') then 1 else 0 end;';
  v_old_allowed text := 'p_crop_id not in (''sunflower'',''wheat'',''potato'',''carrot'',''tomato'')';
  v_new_allowed text := 'p_crop_id not in (''sunflower'',''wheat'',''potato'',''carrot'')';
begin
  v_definition:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  if position(v_old_growth in v_definition)=0 then raise exception 'Expected current growth rule not found; refusing update.'; end if;
  v_definition:=replace(v_definition,v_old_growth,v_new_growth);
  if position(v_old_cost in v_definition)=0 then raise exception 'Expected current seed-price rule not found; refusing update.'; end if;
  v_definition:=replace(v_definition,v_old_cost,v_new_cost);
  if position(v_old_harvest in v_definition)=0 then raise exception 'Expected current harvest-yield rule not found; refusing update.'; end if;
  v_definition:=replace(v_definition,v_old_harvest,v_new_harvest);
  if (length(v_definition)-length(replace(v_definition,v_old_allowed,'')))/length(v_old_allowed)<>2 then
    raise exception 'Expected exactly two field crop allow-lists; refusing to enable Fruit Patch items on ordinary plots.';
  end if;
  v_definition:=replace(v_definition,v_old_allowed,v_new_allowed);
  execute v_definition;
end;
$$;
commit;
