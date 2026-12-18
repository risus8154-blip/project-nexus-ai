begin;

-- Market actions share the global action_id primary key and farm-token-ledger
-- idempotency key. Serialize UUID use across accounts and return a controlled
-- conflict before any listing, inventory, or ledger mutation.
do $market_action$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def := pg_get_functiondef(
    'public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure
  );

  v_old := $old$
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
$old$;

  v_new := $new$
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  -- UUIDs are globally unique across farm actions, not merely per player.
  -- Match the lock order used by delivery/chore claims to serialize retries.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text, 0));

  if exists(
    select 1 from public.novara_farm_actions
    where action_id=p_action_id and telegram_user_id=p_telegram_user_id
  ) then
    select response into v_response
    from public.novara_farm_actions
    where action_id=p_action_id and telegram_user_id=p_telegram_user_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;

  if exists(
    select 1 from public.novara_farm_actions
    where action_id=p_action_id
  ) then
    return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;
$new$;

  if position(v_old in v_def) = 0 then
    raise exception 'Market action idempotency anchor changed; refusing patch';
  end if;

  v_def := replace(v_def, v_old, v_new);
  execute v_def;
end;
$market_action$;

commit;
