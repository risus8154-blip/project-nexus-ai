begin;

do $$
declare v_definition text; v_old text; v_new text;
begin
  v_definition:=pg_get_functiondef('public.novara_farm_claim_delivery(bigint,integer,uuid)'::regprocedure);
  v_old:='if v_task.completed_at is not null then return jsonb_build_object(''ok'',false,''code'',''delivery_already_claimed''); end if;';
  v_new:=v_old||E'\n  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object(''ok'',false,''code'',''xp_daily_cap_reached''); end if;';
  if position(v_old in v_definition)=0 then raise exception 'Could not locate delivery completion guard; aborting safely.'; end if;
  execute replace(v_definition,v_old,v_new);

  v_definition:=pg_get_functiondef('public.novara_farm_claim_chore(bigint,text,uuid)'::regprocedure);
  v_old:='if v_count<1 then return jsonb_build_object(''ok'',false,''code'',''chore_not_complete''); end if;';
  v_new:=v_old||E'\n  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object(''ok'',false,''code'',''xp_daily_cap_reached''); end if;';
  if position(v_old in v_definition)=0 then raise exception 'Could not locate chore completion guard; aborting safely.'; end if;
  execute replace(v_definition,v_old,v_new);
end;
$$;

commit;