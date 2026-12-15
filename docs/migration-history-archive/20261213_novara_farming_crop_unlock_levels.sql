begin;
do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  v_old:='declare v_crop text; v_cost numeric; v_grow integer; v_harvest integer; v_xp integer;';
  v_new:='declare v_crop text; v_cost numeric; v_grow integer; v_harvest integer; v_xp integer; v_total_xp bigint; v_required_level integer;';
  if position(v_old in v_def)=0 then raise exception 'Farm action declaration anchor not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:='if p_crop_id not in (''sunflower'',''potato'',''rhubarb'',''pumpkin'',''zucchini'',''carrot'',''cabbage'',''beetroot'',''cauliflower'',''parsnip'',''radish'',''wheat'') then return jsonb_build_object(''ok'',false,''code'',''invalid_crop''); end if;';
  v_new:=v_old||E'\n    v_required_level:=case p_crop_id when ''sunflower'' then 1 when ''potato'' then 1 when ''rhubarb'' then 1 when ''pumpkin'' then 2 when ''zucchini'' then 2 when ''carrot'' then 2 when ''cabbage'' then 3 when ''beetroot'' then 4 when ''cauliflower'' then 4 when ''parsnip'' then 5 when ''radish'' then 5 when ''wheat'' then 5 else 100 end;\n    select xp into v_total_xp from public.novara_farms where telegram_user_id=p_telegram_user_id;\n    if public.novara_farm_level_from_xp(coalesce(v_total_xp,0))<v_required_level then return jsonb_build_object(''ok'',false,''code'',''crop_locked'',''requiredLevel'',v_required_level); end if;';
  if position(v_old in v_def)=0 then raise exception 'Seed purchase crop gate anchor not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;

  v_def:=pg_get_functiondef('public.novara_farm_get_state(bigint)'::regprocedure);
  v_old:='values(p_telegram_user_id,''sunflower'',2),(p_telegram_user_id,''wheat'',2)';
  v_new:='values(p_telegram_user_id,''sunflower'',2)';
  if position(v_old in v_def)=0 then raise exception 'Starter seed grant anchor not found'; end if;
  execute replace(v_def,v_old,v_new);
end;
$$;
commit;