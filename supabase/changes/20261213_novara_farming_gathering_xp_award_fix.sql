begin;
do $migration$
declare
 v_def text;
 v_old text:='perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);';
 v_new text:='v_xp:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);';
begin
 v_def:=pg_get_functiondef('public.novara_farm_workshop_action(bigint,text,text,integer,uuid)'::regprocedure);
 if position(v_old in v_def)=0 then
  raise exception 'Workshop XP award call not found; aborting safely';
 end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;
commit;
