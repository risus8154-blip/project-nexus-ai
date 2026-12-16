-- Recovered historical Staging migration source for version 20261214075401.
-- Verbatim SQL body from commit 56cbe240a24ea53274c683a7cfd334e922e8c1cc
-- (2026-12-14T07:53:35Z), preceding the recorded history version.
-- Archived for provenance and disposable replay only; do NOT apply to shared databases.

begin;

-- No active rows are inserted here. Until a reviewed economy audit supplies values,
-- fruit planting and direct shop sales remain fail-closed on Staging.
create table if not exists public.novara_farm_fruit_timing_config (
  crop_id text primary key check (crop_id in ('tomato','lemon','blueberry','orange','apple','banana')),
  first_harvest_seconds integer not null check (first_harvest_seconds between 3600 and 2592000),
  regrowth_seconds integer not null check (regrowth_seconds between 3600 and 2592000),
  active boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.novara_farm_fruit_timing_config enable row level security;
revoke all on public.novara_farm_fruit_timing_config from public,anon,authenticated;

create table if not exists public.novara_farm_daily_sale_cap_config (
  id smallint primary key check (id=1),
  max_daily_sale_tokens numeric(24,8) not null check (max_daily_sale_tokens>0),
  active boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.novara_farm_daily_sale_cap_config enable row level security;
revoke all on public.novara_farm_daily_sale_cap_config from public,anon,authenticated;

-- Fruit timing is selected by trusted database configuration, never by the client.
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_fruit_action(bigint,text,integer,text,uuid)'::regprocedure);

  v_old:='v_season text; v_count integer; v_response jsonb;';
  v_new:='v_season text; v_count integer; v_first_harvest_seconds integer; v_regrowth_seconds integer; v_response jsonb;';
  if position(v_old in v_def)=0 then raise exception 'Fruit action declaration did not match expected version'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='v_count:=3+floor(random()*3)::integer;';
  v_new:='select first_harvest_seconds,regrowth_seconds into v_first_harvest_seconds,v_regrowth_seconds from public.novara_farm_fruit_timing_config where crop_id=p_crop_id and active=true; if not found then return jsonb_build_object(''ok'',false,''code'',''fruit_timing_not_configured''); end if; v_count:=3+floor(random()*3)::integer;';
  if position(v_old in v_def)=0 then raise exception 'Fruit planting harvest-count point not found'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='next_harvest_at=v_now+interval ''24 seconds'',harvests_remaining=v_count';
  v_new:='next_harvest_at=v_now+make_interval(secs=>v_first_harvest_seconds),harvests_remaining=v_count';
  if position(v_old in v_def)=0 then raise exception 'Fruit first-harvest timer not found'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='if v_plot.harvests_remaining>1 then';
  v_new:='if v_plot.harvests_remaining>1 then select regrowth_seconds into v_regrowth_seconds from public.novara_farm_fruit_timing_config where crop_id=v_plot.crop_id and active=true; if not found then return jsonb_build_object(''ok'',false,''code'',''fruit_timing_not_configured''); end if;';
  if position(v_old in v_def)=0 then raise exception 'Fruit regrowth branch not found'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='next_harvest_at=v_now+interval ''24 seconds''';
  v_new:='next_harvest_at=v_now+make_interval(secs=>v_regrowth_seconds)';
  if position(v_old in v_def)=0 then raise exception 'Fruit regrowth timer not found'; end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end;
$migration$;

-- Direct shop payouts have a UTC-day per-player cap. Player-market transfers are
-- intentionally excluded because they transfer existing NOVARA between players.
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_sell_crop(bigint,text,integer,uuid)'::regprocedure);

  v_old:='v_used numeric(24,8);';
  v_new:='v_used numeric(24,8); v_daily_cap numeric(24,8); v_daily_paid numeric(24,8);';
  if position(v_old in v_def)=0 then raise exception 'Shop sale declaration did not match expected version'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:='select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;';
  v_new:='select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
  select max_daily_sale_tokens into v_daily_cap from public.novara_farm_daily_sale_cap_config where id=1 and active=true;
  if not found then return jsonb_build_object(''ok'',false,''code'',''daily_sale_cap_not_configured''); end if;
  select coalesce(sum(delta),0) into v_daily_paid from public.novara_farm_token_ledger
    where telegram_user_id=p_telegram_user_id and event_type=''farm_market_sale''
      and created_at >= (date_trunc(''day'',clock_timestamp() at time zone ''UTC'') at time zone ''UTC'');
  if v_daily_paid+v_total>v_daily_cap then return jsonb_build_object(''ok'',false,''code'',''daily_sale_limit_reached'',''dailyLimit'',v_daily_cap,''alreadyPaid'',v_daily_paid); end if;';
  if position(v_old in v_def)=0 then raise exception 'Shop sale pool lock point not found'; end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end;
$migration$;

commit;
