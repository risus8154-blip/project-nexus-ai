-- Make animal health's daily deterministic check use the same UTC day boundary
-- as the rest of NOVARA Farming's daily limits.
create or replace function public.novara_farm_get_animal_state(p_telegram_user_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_now timestamptz:=clock_timestamp();
 v_today date:=(v_now at time zone 'UTC')::date;
 v_barn integer;
 v_buildings jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id;

 update public.novara_farm_animals a
 set disease_code=case
      when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||v_today::text),1,3))::bit(12)::int)<62
      then 'seasonal_fever' else null end,
     disease_started_at=case
      when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||v_today::text),1,3))::bit(12)::int)<62
      then v_now else null end,
     last_health_check_on=v_today
 where a.telegram_user_id=p_telegram_user_id
   and a.last_health_check_on<v_today
   and a.mature_at<=v_now
   and a.disease_code is null;

 select coalesce(jsonb_object_agg(building_id,jsonb_build_object('level',level,'updatedAt',updated_at)),'{}'::jsonb)
 into v_buildings from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id;

 return jsonb_build_object('ok',true,'animals',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',a.id,'type',a.animal_type,'sex',a.sex,'matureAt',a.mature_at,
   'mature',a.mature_at<=v_now,'motherId',a.mother_id,'fatherId',a.father_id,
   'breedReadyAt',a.breeding_ready_at,'disease',a.disease_code,'sick',a.disease_code is not null,
   'lastTreatedAt',a.last_treated_at,'fedAt',a.last_fed_at,'readyAt',a.product_ready_at,
   'productReady',a.product_ready_at is not null and a.product_ready_at<=v_now,
   'needsFeed',a.last_fed_at is null and a.mature_at<=v_now,
   'product',case a.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end
  ) order by a.created_at,a.id)
  from public.novara_farm_animals a where a.telegram_user_id=p_telegram_user_id
 ),'[]'::jsonb),'barnLevel',v_barn,'maxAnimals',10+(v_barn-1)*5,'buildings',v_buildings);
end;
$function$;

comment on function public.novara_farm_get_animal_state(bigint) is
'Returns animal state and performs the deterministic daily health check using the UTC calendar date.';
