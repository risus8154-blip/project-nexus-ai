-- Recheck XP unlocks at planting time, not only at seed purchase.
-- A player may acquire seeds through the player market; that must not bypass crop unlocks.
begin;
do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);

  v_old := $q$if p_action='plant' then
      if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object('ok',false,'code','plot_not_empty_or_invalid_crop'); end if;
      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','crop_out_of_season','season',v_season); end if;$q$;

  v_new := $q$if p_action='plant' then
      if p_crop_id is null or p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object('ok',false,'code','plot_not_empty_or_invalid_crop'); end if;
      v_required_level:=case p_crop_id
        when 'sunflower' then 1 when 'potato' then 1 when 'rhubarb' then 1
        when 'pumpkin' then 2 when 'zucchini' then 2 when 'carrot' then 2 when 'yam' then 2
        when 'cabbage' then 3 when 'broccoli' then 3 when 'soybean' then 3 when 'beetroot' then 3 when 'pepper' then 3
        when 'cauliflower' then 4 when 'parsnip' then 4
        when 'eggplant' then 5 when 'corn' then 5 when 'onion' then 5 when 'radish' then 5 when 'wheat' then 5
        when 'turnip' then 6 when 'kale' then 7 when 'artichoke' then 8 when 'barley' then 14
        else 100 end;
      select xp into v_total_xp from public.novara_farms where telegram_user_id=p_telegram_user_id;
      if public.novara_farm_level_from_xp(coalesce(v_total_xp,0))<v_required_level then
        return jsonb_build_object('ok',false,'code','crop_locked','requiredLevel',v_required_level);
      end if;
      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','crop_out_of_season','season',v_season); end if;$q$;

  if position(v_old in v_def)=0 then
    raise exception 'Expected planting block not found; refusing to modify farm action';
  end if;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then
    raise exception 'Expected exactly one planting block';
  end if;

  execute replace(v_def,v_old,v_new);
end;
$$;
commit;
