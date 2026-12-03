-- Runs after the discovery schema and game-agent queue drafts on a disposable DB.
insert into auth.users(id) values
  ('33333333-3333-4333-8333-333333333333'),
  ('44444444-4444-4444-8444-444444444444');

set role service_role;
insert into public.nexus_game_agent_registry
  (game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,automation_status,permitted_actions,evidence,evidence_checked_at,evidence_expires_at,active)
values
  ('demo-permitted','Demo Permitted','demo.example','https://demo.example/terms','https://demo.example/api',
   'permitted',array['read_status']::text[],'{"source":"publisher docs"}'::jsonb,now(),now()+interval '30 days',true),
  ('demo-unverified','Demo Unverified','unverified.example','https://unverified.example/terms',null,
   'unverified','{}'::text[],'{}'::jsonb,null,null,false);
reset role;

do $BODY$
begin
  if has_table_privilege('anon','public.nexus_game_agent_registry','select') then
    raise exception 'anon can read game-agent registry';
  end if;
  if has_table_privilege('anon','public.nexus_game_agent_tasks','select') then
    raise exception 'anon can read game-agent tasks';
  end if;
  if not has_table_privilege('authenticated','public.nexus_game_agent_tasks','select') then
    raise exception 'authenticated role cannot read own game-agent tasks';
  end if;
end
$BODY$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
insert into public.nexus_game_agent_tasks(user_id,game_slug,action,idempotency_key)
values ('33333333-3333-4333-8333-333333333333','demo-permitted','read_status','user-a-monitor-0001');

do $BODY$
declare visible_rows integer;
begin
  select count(*) into visible_rows from public.nexus_game_agent_tasks;
  if visible_rows <> 1 then raise exception 'user A task visibility is not isolated'; end if;

  begin
    insert into public.nexus_game_agent_tasks(user_id,game_slug,action,idempotency_key)
    values ('44444444-4444-4444-8444-444444444444','demo-permitted','read_status','cross-user-task-0001');
    raise exception 'cross-user task insert was accepted';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.nexus_game_agent_tasks(user_id,game_slug,action,idempotency_key)
    values ('33333333-3333-4333-8333-333333333333','demo-permitted','gameplay','gameplay-task-0001');
    raise exception 'authenticated client created a gameplay task';
  exception when insufficient_privilege then null;
  end;

  update public.nexus_game_agent_tasks set status='paused', enabled=false;
  if not exists (select 1 from public.nexus_game_agent_tasks where status='paused' and enabled=false) then
    raise exception 'user cannot pause own monitor task';
  end if;
end
$BODY$;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
do $BODY$
declare visible_rows integer;
begin
  select count(*) into visible_rows from public.nexus_game_agent_tasks;
  if visible_rows <> 0 then raise exception 'user B can see user A tasks'; end if;
end
$BODY$;
commit;

set role service_role;
insert into public.nexus_game_agent_tasks(user_id,game_slug,action,idempotency_key,user_approved,approved_at)
values ('33333333-3333-4333-8333-333333333333','demo-permitted','gameplay','server-created-task-0001',true,now());
reset role;

do $BODY$
begin
  if not exists (
    select 1 from public.nexus_game_agent_tasks
    where idempotency_key='server-created-task-0001' and action='gameplay'
      and user_approved=true and approved_at is not null
  ) then raise exception 'server-side approved action task was not persisted'; end if;
  begin
    insert into public.nexus_game_agent_registry
      (game_slug,game_name,official_domain,official_terms_url,automation_status,permitted_actions)
    values ('invalid-permitted','Invalid','invalid.example','https://invalid.example/terms','permitted',array['gameplay']::text[]);
    raise exception 'permitted registry row without evidence was accepted';
  exception when check_violation then null;
  end;
end
$BODY$;

delete from auth.users where id='33333333-3333-4333-8333-333333333333';
delete from auth.users where id='44444444-4444-4444-8444-444444444444';
