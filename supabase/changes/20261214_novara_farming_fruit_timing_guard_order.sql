begin;

do $guard$
declare
  v_def text;
  v_old_plant text := $old$     update public.novara_farm_seeds set quantity=quantity-1
       where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
     if not found then return jsonb_build_object('ok',false,'code','fruit_seed_unavailable'); end if;
     select first_harvest_seconds,regrowth_seconds into v_first_harvest_seconds,v_regrowth_seconds from public.novara_farm_fruit_timing_config where crop_id=p_crop_id and active=true; if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if; v_count:=3+floor(random()*3)::integer;$old$;
  v_new_plant text := $new$     select first_harvest_seconds,regrowth_seconds into v_first_harvest_seconds,v_regrowth_seconds
       from public.novara_farm_fruit_timing_config where crop_id=p_crop_id and active=true;
     if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if;
     update public.novara_farm_seeds set quantity=quantity-1
       where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
     if not found then return jsonb_build_object('ok',false,'code','fruit_seed_unavailable'); end if;
     v_count:=3+floor(random()*3)::integer;$new$;
  v_old_harvest text := $old$     insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
       values(p_telegram_user_id,v_plot.crop_id,1)
       on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
     if v_plot.harvests_remaining>1 then select regrowth_seconds into v_regrowth_seconds from public.novara_farm_fruit_timing_config where crop_id=v_plot.crop_id and active=true; if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if;
       update public.novara_farm_fruit_plots set harvests_remaining=harvests_remaining-1,$old$;
  v_new_harvest text := $new$     if v_plot.harvests_remaining>1 then
       select regrowth_seconds into v_regrowth_seconds from public.novara_farm_fruit_timing_config
         where crop_id=v_plot.crop_id and active=true;
       if not found then return jsonb_build_object('ok',false,'code','fruit_timing_not_configured'); end if;
     end if;
     insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
       values(p_telegram_user_id,v_plot.crop_id,1)
       on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
     if v_plot.harvests_remaining>1 then
       update public.novara_farm_fruit_plots set harvests_remaining=harvests_remaining-1,$new$;
begin
  v_def:=pg_get_functiondef('public.novara_farm_fruit_action(bigint,text,integer,text,uuid)'::regprocedure);
  if position(v_old_plant in v_def)=0 or position(v_old_harvest in v_def)=0 then
    raise exception 'Fruit action guard anchors changed; refusing unsafe patch';
  end if;
  v_def:=replace(v_def,v_old_plant,v_new_plant);
  v_def:=replace(v_def,v_old_harvest,v_new_harvest);
  execute v_def;
end;
$guard$;

commit;