begin;
do $migration$
declare
 v_def text;
 v_old_decl text:='v_feed_required integer; v_wheat integer; v_corn integer; v_remaining integer;';
 v_new_decl text:='v_feed_required integer; v_sunflower integer; v_wheat integer; v_corn integer; v_remaining integer;';
 v_old_block text;
 v_new_block text;
begin
 v_old_block:=$old$
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
  select coalesce(quantity,0) into v_corn from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
  if coalesce(v_wheat,0)+coalesce(v_corn,0)<v_feed_required then
   return jsonb_build_object('ok',false,'code','insufficient_feed','required',v_feed_required,'available',coalesce(v_wheat,0)+coalesce(v_corn,0),'items',jsonb_build_array('wheat','corn'));
  end if;
  v_remaining:=v_feed_required;
  if coalesce(v_wheat,0)>0 then
   v_count:=least(v_remaining,v_wheat);
   update public.novara_farm_inventory set quantity=quantity-v_count where telegram_user_id=p_telegram_user_id and item_id='wheat';
   v_remaining:=v_remaining-v_count;
  end if;
  if v_remaining>0 then update public.novara_farm_inventory set quantity=quantity-v_remaining
   where telegram_user_id=p_telegram_user_id and item_id='corn'; end if;
  update public.novara_farm_animals set last_fed_at=v_now,product_ready_at=v_now+interval '24 hours'
   where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);
$old$;
 v_new_block:=$new$
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  if v_animal.animal_type='chicken' then
   select coalesce(quantity,0) into v_sunflower from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='sunflower' for update;
   if coalesce(v_sunflower,0)<1 then
    return jsonb_build_object('ok',false,'code','insufficient_feed','required',1,'available',coalesce(v_sunflower,0),'items',jsonb_build_array('sunflower'));
   end if;
   update public.novara_farm_inventory set quantity=quantity-1
    where telegram_user_id=p_telegram_user_id and item_id='sunflower';
  else
   select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
   select coalesce(quantity,0) into v_corn from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
   if coalesce(v_wheat,0)+coalesce(v_corn,0)<v_feed_required then
    return jsonb_build_object('ok',false,'code','insufficient_feed','required',v_feed_required,'available',coalesce(v_wheat,0)+coalesce(v_corn,0),'items',jsonb_build_array('wheat','corn'));
   end if;
   v_remaining:=v_feed_required;
   if coalesce(v_wheat,0)>0 then
    v_count:=least(v_remaining,v_wheat);
    update public.novara_farm_inventory set quantity=quantity-v_count where telegram_user_id=p_telegram_user_id and item_id='wheat';
    v_remaining:=v_remaining-v_count;
   end if;
   if v_remaining>0 then update public.novara_farm_inventory set quantity=quantity-v_remaining
    where telegram_user_id=p_telegram_user_id and item_id='corn'; end if;
  end if;
  update public.novara_farm_animals set last_fed_at=v_now,product_ready_at=v_now+interval '24 hours'
   where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);
$new$;
 v_def:=pg_get_functiondef('public.novara_farm_animal_action(bigint,text,text,uuid,uuid)'::regprocedure);
 if position(v_old_decl in v_def)=0 or position(v_old_block in v_def)=0 then
  raise exception 'Animal feeding function pattern mismatch; aborting safely';
 end if;
 v_def:=replace(v_def,v_old_decl,v_new_decl);
 v_def:=replace(v_def,v_old_block,v_new_block);
 execute v_def;
end;
$migration$;
commit;
