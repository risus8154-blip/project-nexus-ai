-- Make daily chore claims safely retryable after a committed response is lost.
begin;

CREATE OR REPLACE FUNCTION public.novara_farm_claim_chore(
  p_telegram_user_id bigint,
  p_chore_id text,
  p_action_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_count integer;
  v_xp integer := 1;
  v_response jsonb;
  v_existing_chore text;
  v_existing_xp smallint;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_chore_id not in ('plant','water','harvest') or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
        and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_chore_claim'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  -- Serialize action IDs across players so concurrent cross-account reuse
  -- returns a controlled conflict instead of a unique-constraint exception.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text, 0));

  select response into v_response
    from public.novara_farm_actions
   where action_id=p_action_id and telegram_user_id=p_telegram_user_id;
  if found then
    return v_response || jsonb_build_object('duplicate',true);
  end if;

  select chore_id,xp_awarded into v_existing_chore,v_existing_xp
    from public.novara_farm_daily_chore_claims
   where action_id=p_action_id and telegram_user_id=p_telegram_user_id;
  if found then
    return jsonb_build_object('ok',true,'duplicate',true,'action','chore_claimed',
      'choreId',v_existing_chore,'xpReward',v_existing_xp);
  end if;

  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id)
     or exists(select 1 from public.novara_farm_daily_chore_claims where action_id=p_action_id) then
    return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;

  select count(*) into v_count from public.novara_farm_actions
    where telegram_user_id=p_telegram_user_id and action_type=p_chore_id
      and created_at >= (v_day::timestamp at time zone 'UTC') and created_at < ((v_day+1)::timestamp at time zone 'UTC');
  if v_count<1 then return jsonb_build_object('ok',false,'code','chore_not_complete'); end if;
  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object('ok',false,'code','xp_daily_cap_reached'); end if;

  insert into public.novara_farm_daily_chore_claims(telegram_user_id,task_day,chore_id,action_id,xp_awarded)
    values(p_telegram_user_id,v_day,p_chore_id,p_action_id,v_xp)
    on conflict(telegram_user_id,task_day,chore_id) do nothing;
  if not found then return jsonb_build_object('ok',false,'code','chore_already_claimed'); end if;

  perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);
  v_response:=jsonb_build_object('ok',true,'action','chore_claimed','choreId',p_chore_id,'xpReward',v_xp);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'chore_claim',v_response);
  return v_response;
end;
$$;

REVOKE ALL ON FUNCTION public.novara_farm_claim_chore(bigint,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.novara_farm_claim_chore(bigint,text,uuid) TO service_role;

commit;
