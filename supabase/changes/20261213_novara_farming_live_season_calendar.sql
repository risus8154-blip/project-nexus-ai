create or replace function public.novara_farm_crop_seasons(p_crop_id text)
returns text[]
language sql immutable
set search_path=''
as $function$
 select case p_crop_id
  when 'sunflower' then array['Spring','Summer']::text[]
  when 'potato' then array['Summer','Autumn','Winter']::text[]
  when 'rhubarb' then array['Spring']::text[]
  when 'pumpkin' then array['Autumn']::text[]
  when 'zucchini' then array['Summer']::text[]
  when 'carrot' then array['Spring','Autumn']::text[]
  when 'yam' then array['Autumn']::text[]
  when 'cabbage' then array['Spring','Winter']::text[]
  when 'broccoli' then array['Autumn']::text[]
  when 'soybean' then array['Spring','Autumn']::text[]
  when 'beetroot' then array['Summer','Winter']::text[]
  when 'pepper' then array['Summer']::text[]
  when 'cauliflower' then array['Summer','Winter']::text[]
  when 'parsnip' then array['Winter']::text[]
  when 'eggplant' then array['Summer']::text[]
  when 'corn' then array['Spring']::text[]
  when 'onion' then array['Winter']::text[]
  when 'radish' then array['Summer']::text[]
  when 'wheat' then array['Spring','Summer','Autumn','Winter']::text[]
  when 'turnip' then array['Winter']::text[]
  when 'kale' then array['Spring','Winter']::text[]
  when 'artichoke' then array['Autumn']::text[]
  when 'barley' then array['Spring','Autumn']::text[]
  when 'tomato' then array['Spring','Autumn']::text[]
  when 'lemon' then array['Summer','Winter']::text[]
  when 'blueberry' then array['Spring','Winter']::text[]
  when 'orange' then array['Spring','Summer']::text[]
  when 'apple' then array['Autumn','Winter']::text[]
  when 'banana' then array['Summer','Autumn']::text[]
  else array[]::text[]
 end;
$function$;
create or replace function public.novara_farm_get_season(p_at timestamptz default clock_timestamp())
returns jsonb
language sql stable
set search_path=''
as $function$
 with clock as (
  select p_at as server_time,
   floor(extract(epoch from (p_at-timestamptz '2026-12-07 00:00:00+00'))/604800)::bigint as week_index
 ), season as (
  select server_time,week_index,
   mod(mod(week_index,4)+4,4)::integer as season_index,
   timestamptz '2026-12-07 00:00:00+00'+(week_index*interval '7 days') as starts_at
  from clock
 )
 select jsonb_build_object(
  'name',(array['Spring','Summer','Autumn','Winter'])[(season_index+1)],
  'day',(floor(extract(epoch from (server_time-starts_at))/86400)::integer+1),
  'week',(week_index+1),
  'timezone','UTC',
  'serverTime',server_time,
  'startsAt',starts_at,
  'nextSeason',(array['Spring','Summer','Autumn','Winter'])[((season_index+1)%4)+1],
  'nextSeasonAt',starts_at+interval '7 days'
 ) from season;
$function$;
revoke all on function public.novara_farm_crop_seasons(text) from public,anon,authenticated;
revoke all on function public.novara_farm_get_season(timestamptz) from public,anon,authenticated;
grant execute on function public.novara_farm_crop_seasons(text) to service_role;
grant execute on function public.novara_farm_get_season(timestamptz) to service_role;
do $migration$
declare v_def text; v_old text; v_new text;
begin
 v_def:=pg_get_functiondef('public.novara_farm_get_state(bigint)'::regprocedure);
 v_old:=$q
 v_new:=$q
 if position(v_old in v_def)=0 then raise exception 'Farm state JSON insertion point not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
 v_old:='v_required_level integer;';
 v_new:='v_required_level integer; v_season text;';
 if position(v_old in v_def)=0 then raise exception 'Farm action declaration not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='  if p_action=''buy_seed'' then';
 v_new:='  v_season:=public.novara_farm_get_season(v_now)->>''name'';'||chr(10)||v_old;
 if position(v_old in v_def)=0 then raise exception 'Farm buy-seed branch not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:=$q$    if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then return jsonb_build_object('ok',false,'code','invalid_crop'); end if;$q$;
 v_new:=v_old||chr(10)||'    if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Buy-seed crop validation not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:=$q$      if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object('ok',false,'code','plot_not_empty_or_invalid_crop'); end if;$q$;
 v_new:=v_old||chr(10)||'      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Plant crop validation not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;
inventory',v_inventory,'market',v_market$q$;
 v_new:=''inventory',v_inventory,'market',v_market,'season',public.novara_farm_get_season(clock_timestamp())';
 if position(v_old in v_def)=0 then raise exception 'Farm state JSON insertion point not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
 v_old:='v_required_level integer;';
 v_new:='v_required_level integer; v_season text;';
 if position(v_old in v_def)=0 then raise exception 'Farm action declaration not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='  if p_action=''buy_seed'' then';
 v_new:='  v_season:=public.novara_farm_get_season(v_now)->>''name'';'||chr(10)||v_old;
 if position(v_old in v_def)=0 then raise exception 'Farm buy-seed branch not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='    if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then return jsonb_build_object(''ok'',false,''code'',''invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'    if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Buy-seed crop validation not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='      if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object(''ok'',false,''code'',''plot_not_empty_or_invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Plant crop validation not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;
inventory',v_inventory,'market',v_market,'season',public.novara_farm_get_season(clock_timestamp())$q$;
 if position(v_old in v_def)=0 then raise exception 'Farm state JSON insertion point not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
 v_old:='v_required_level integer;';
 v_new:='v_required_level integer; v_season text;';
 if position(v_old in v_def)=0 then raise exception 'Farm action declaration not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='  if p_action=''buy_seed'' then';
 v_new:='  v_season:=public.novara_farm_get_season(v_now)->>''name'';'||chr(10)||v_old;
 if position(v_old in v_def)=0 then raise exception 'Farm buy-seed branch not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='    if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then return jsonb_build_object(''ok'',false,''code'',''invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'    if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Buy-seed crop validation not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='      if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object(''ok'',false,''code'',''plot_not_empty_or_invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Plant crop validation not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;
inventory',v_inventory,'market',v_market$q$;
 v_new:=''inventory',v_inventory,'market',v_market,'season',public.novara_farm_get_season(clock_timestamp())';
 if position(v_old in v_def)=0 then raise exception 'Farm state JSON insertion point not found'; end if;
 execute replace(v_def,v_old,v_new);

 v_def:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
 v_old:='v_required_level integer;';
 v_new:='v_required_level integer; v_season text;';
 if position(v_old in v_def)=0 then raise exception 'Farm action declaration not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='  if p_action=''buy_seed'' then';
 v_new:='  v_season:=public.novara_farm_get_season(v_now)->>''name'';'||chr(10)||v_old;
 if position(v_old in v_def)=0 then raise exception 'Farm buy-seed branch not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='    if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') then return jsonb_build_object(''ok'',false,''code'',''invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'    if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Buy-seed crop validation not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:='      if p_crop_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley') or v_plot.crop_id is not null then return jsonb_build_object(''ok'',false,''code'',''plot_not_empty_or_invalid_crop''); end if;';
 v_new:=v_old||chr(10)||'      if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object(''ok'',false,''code'',''crop_out_of_season'',''season'',v_season); end if;';
 if position(v_old in v_def)=0 then raise exception 'Plant crop validation not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;
