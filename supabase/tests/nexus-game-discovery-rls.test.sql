-- Runs after the draft migration against a disposable PostgreSQL instance.
insert into auth.users(id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into public.nexus_user_game_watchlist
  (user_id,game_name,official_url,stage,cover_image_url,tracking_status)
values
  ('11111111-1111-4111-8111-111111111111','User A Game','https://game-a.example','research','https://cdn.example/game-a-cover.webp','watching'),
  ('22222222-2222-4222-8222-222222222222','User B Game','https://game-b.example','live',null,'playing');

do $BODY$
declare saved_cover text;
begin
  select cover_image_url into saved_cover
    from public.nexus_user_game_watchlist
    where official_url='https://game-a.example';
  if saved_cover <> 'https://cdn.example/game-a-cover.webp' then
    raise exception 'game cover image URL was not persisted';
  end if;
  begin
    insert into public.nexus_user_game_watchlist(user_id,game_name,official_url,cover_image_url)
    values ('11111111-1111-4111-8111-111111111111','Invalid image URL','https://invalid-cover.example','http://not-https.example/cover.png');
    raise exception 'watchlist accepted a non-HTTPS cover image URL';
  exception when check_violation then null;
  end;
end
$BODY$;

do $BODY$
begin
  if has_table_privilege('anon','public.nexus_user_game_watchlist','select') then
    raise exception 'anon unexpectedly has access to user game watchlist';
  end if;
  if not has_table_privilege('authenticated','public.nexus_user_game_watchlist','select') then
    raise exception 'authenticated role is missing watchlist select grant';
  end if;
  if not has_table_privilege('authenticated','public.nexus_user_game_watchlist','insert') then
    raise exception 'authenticated role is missing watchlist insert grant';
  end if;
  if not has_table_privilege('authenticated','public.nexus_user_game_watchlist','update') then
    raise exception 'authenticated role is missing watchlist update grant';
  end if;
  if not has_table_privilege('authenticated','public.nexus_user_game_watchlist','delete') then
    raise exception 'authenticated role is missing watchlist delete grant';
  end if;
  if has_table_privilege('authenticated','public.nexus_game_discovery_runs','select') then
    raise exception 'authenticated role can read private discovery run logs';
  end if;
end
$BODY$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $BODY$
declare visible_rows integer; affected_rows integer;
begin
  select count(*) into visible_rows from public.nexus_user_game_watchlist;
  if visible_rows <> 1 then
    raise exception 'user A can see % watchlist rows, expected exactly 1', visible_rows;
  end if;

  insert into public.nexus_user_game_watchlist(user_id,game_name,official_url)
  values ('11111111-1111-4111-8111-111111111111','User A Own Insert','https://game-a-new.example');

  begin
    insert into public.nexus_user_game_watchlist(user_id,game_name,official_url)
    values ('22222222-2222-4222-8222-222222222222','Cross-user Insert','https://cross-insert.example');
    raise exception 'RLS allowed cross-user insert';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.nexus_user_game_watchlist
      set user_id='22222222-2222-4222-8222-222222222222'
      where official_url='https://game-a.example';
    raise exception 'RLS allowed ownership reassignment';
  exception when insufficient_privilege then null;
  end;

  delete from public.nexus_user_game_watchlist
    where official_url='https://game-b.example';
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then raise exception 'user A deleted another user watchlist row'; end if;
end
$BODY$;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $BODY$
declare visible_rows integer;
begin
  select count(*) into visible_rows from public.nexus_user_game_watchlist;
  if visible_rows <> 1 then
    raise exception 'user B can see % watchlist rows, expected exactly 1', visible_rows;
  end if;
end
$BODY$;
commit;

set role service_role;
insert into public.nexus_game_discoveries
  (external_id,title,source_url,source_name,observed_at)
values
  ('game-news-1','Original title','https://news.google.com/rss/articles/test-1','Test feed',now());
insert into public.nexus_game_discoveries
  (external_id,title,source_url,source_name,observed_at)
values
  ('game-news-2','Duplicate URL must not overwrite','https://news.google.com/rss/articles/test-1','Test feed',now())
on conflict (source_url) do nothing;
update public.nexus_game_discoveries
  set last_seen_at=now()
  where source_url='https://news.google.com/rss/articles/test-1';
insert into public.nexus_game_discovery_runs
  (trigger_type,run_status,sources_total,sources_healthy,items_found,items_upserted,items_seen,started_at,completed_at,source_results)
values ('cron','healthy',3,3,1,1,1,now(),now(),'[]'::jsonb);
reset role;

do $BODY$
declare discovered_rows integer; saved_title text; scheduled_jobs integer; cron_schedule text;
begin
  select count(*), min(title) into discovered_rows, saved_title
    from public.nexus_game_discoveries
    where source_url='https://news.google.com/rss/articles/test-1';
  if discovered_rows <> 1 or saved_title <> 'Original title' then
    raise exception 'discovery upsert is not idempotent';
  end if;
  select count(*), min(schedule) into scheduled_jobs, cron_schedule
    from cron.job
    where jobname='nexus-game-discovery-every-six-hours';
  if scheduled_jobs <> 1 or cron_schedule <> '17 1,7,13,19 * * *' then
    raise exception 'six-hour discovery schedule was not registered as expected';
  end if;
end
$BODY$;

delete from auth.users where id='11111111-1111-4111-8111-111111111111';
