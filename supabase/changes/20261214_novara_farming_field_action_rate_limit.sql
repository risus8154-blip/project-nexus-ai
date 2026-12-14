-- Protect the field-action RPC from scripted high-frequency farming.
-- Limits are per player and UTC day; only successful, non-replayed actions count.
begin;

create table if not exists public.novara_farm_action_rate_limits (
  telegram_user_id bigint primary key references public.novara_farms(telegram_user_id) on delete cascade,
  action_day date not null,
  action_count integer not null default 0 check (action_count between 0 and 10000),
  last_action_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.novara_farm_action_rate_limits enable row level security;
revoke all on public.novara_farm_action_rate_limits from public, anon, authenticated;

do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);

  v_old := 'v_response jsonb; v_now timestamptz:=clock_timestamp();';
  v_new := 'v_response jsonb; v_now timestamptz:=clock_timestamp();' || E'
  v_rate_day date := (clock_timestamp() at time zone ''UTC'')::date;
  v_rate_count integer;
  v_last_action_at timestamptz;
  v_rate_now timestamptz;';
  if position(v_old in v_def)=0 then
    raise exception 'Could not locate field action declarations; refusing to patch';
  end if;
  v_def := replace(v_def,v_old,v_new);

  v_old := $q$  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
$q$;
  v_new := v_old || $q$  -- Advisory lock serializes this user's field actions, including the rate-limit check.
  v_rate_now:=clock_timestamp();
  insert into public.novara_farm_action_rate_limits(telegram_user_id,action_day,action_count)
    values(p_telegram_user_id,v_rate_day,0) on conflict(telegram_user_id) do nothing;
  select action_day,action_count,last_action_at
    into v_rate_day,v_rate_count,v_last_action_at
    from public.novara_farm_action_rate_limits
    where telegram_user_id=p_telegram_user_id for update;
  if v_rate_day < (v_rate_now at time zone 'UTC')::date then
    update public.novara_farm_action_rate_limits
      set action_day=(v_rate_now at time zone 'UTC')::date,
          action_count=0,last_action_at=null,updated_at=v_rate_now
      where telegram_user_id=p_telegram_user_id;
    v_rate_count:=0;
    v_last_action_at:=null;
  end if;
  if v_rate_count>=10000 then
    return jsonb_build_object('ok',false,'code','field_action_daily_limit','dailyLimit',10000);
  end if;
  if v_last_action_at is not null and v_rate_now-v_last_action_at<interval '250 milliseconds' then
    return jsonb_build_object('ok',false,'code','field_action_rate_limited','retryAfterMs',
      greatest(1,ceil(extract(epoch from (interval '250 milliseconds'-(v_rate_now-v_last_action_at)))*1000)::integer));
  end if;
$q$;
  if position(v_old in v_def)=0 then
    raise exception 'Could not locate field action idempotency block; refusing to patch';
  end if;
  v_def := replace(v_def,v_old,v_new);

  v_old := '  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object(''action'',p_action,''ok'',true);';
  v_new := '  update public.novara_farm_action_rate_limits' || E'
    set action_count=action_count+1,last_action_at=clock_timestamp(),updated_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id;' || E'
' || v_old;
  if position(v_old in v_def)=0 then
    raise exception 'Could not locate field action success block; refusing to patch';
  end if;
  v_def := replace(v_def,v_old,v_new);

  execute v_def;
end;
$$;

revoke all on table public.novara_farm_action_rate_limits from public, anon, authenticated;
commit;
