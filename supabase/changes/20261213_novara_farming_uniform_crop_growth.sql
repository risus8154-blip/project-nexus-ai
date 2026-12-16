begin;
do $$
declare
  v_definition text;
  v_old text := 'v_grow:=case v_plot.crop_id when ''sunflower'' then 24 when ''wheat'' then 18 when ''potato'' then 28 when ''carrot'' then 32 when ''tomato'' then 38 else 999999 end;';
  v_new text := 'v_grow:=case when v_plot.crop_id in (''sunflower'',''wheat'',''potato'',''carrot'',''tomato'') then 24 else 999999 end;';
begin
  v_definition:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  if position(v_old in v_definition)=0 then
    raise exception 'Expected crop growth-time rule not found; refusing to alter harvest timing.';
  end if;
  execute replace(v_definition,v_old,v_new);
end;
$$;
commit;