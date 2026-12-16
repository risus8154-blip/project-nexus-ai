begin;

do $migration$
declare
  v_def text;
  v_old text := 'if not found then return jsonb_build_object(''ok'',false,''code'',''delivery_not_found''); end if;';
  v_new text := v_old || E'\n  if v_task.quantity<>1 then return jsonb_build_object(''ok'',false,''code'',''delivery_board_refresh_required''); end if;';
  v_count integer;
begin
  v_def:=pg_get_functiondef('public.novara_farm_claim_delivery(bigint,integer,uuid)'::regprocedure);
  v_count:=(length(v_def)-length(replace(v_def,v_old,'')))/length(v_old);
  if v_count<>1 then
    raise exception 'Expected one delivery-not-found guard in claim RPC; found %',v_count;
  end if;
  v_def:=replace(v_def,v_old,v_new);
  if position('delivery_board_refresh_required' in v_def)=0 then
    raise exception 'Failed to add stale delivery quantity guard';
  end if;
  execute v_def;
end;
$migration$;

commit;