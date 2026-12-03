-- Runs after the discovery schema and game-agent queue drafts on a disposable DB.
insert into auth.users(id) values
  ('33333333-3333-4333-8333-333333333333'),
  ('44444444-4444-4444-8444-444444444444');

set role service_role;
insert into public.nexus_game_agent_registry
  (game_slug,game_name,official_domain,official_terms_url,official_api_docs_url,automation_status,permitted_actions,evidence,evidence_checked_at,evidence_expires_at,adapter_version,active)
values
  ('demo-permitted','Demo Permitted','demo.example','https://demo.example/terms','https://demo.example/api',
   'permitted',array['read_status']::text[],'{"source":"publisher docs"}'::jsonb,now(),now()+interval '30 days','demo-readonly-v1',true),
  ('demo-unverified','Demo Unverified','unverified.example','https://unverified.example/terms',null,
   'unverified','{}'::text[],'{}'::jsonb,null,null,null,false),
  ('demo-expired','Demo Expired','expired.example','https://expired.example/terms','https://expired.example/api',
   'read_only',array['read_status']::text[],'{"source":"expired publisher docs"}'::jsonb,now()-interval '2 days',now()-interval '1 day','demo-readonly-v1',true);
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
  if has_function_privilege('authenticated','nexus_private.nexus_claim_due_game_agent_tasks(integer)','execute') then
    raise exception 'authenticated role can invoke the service-only task lease function';
  end if;
  if not has_function_privilege('service_role','nexus_private.nexus_claim_due_game_agent_tasks(integer)','execute') then
    raise exception 'service_role cannot invoke the task lease function';
  end if;
  if has_function_privilege('authenticated','nexus_private.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute') then
    raise exception 'authenticated role can invoke the service-only task completion function';
  end if;
  if not has_function_privilege('service_role','nexus_private.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute') then
    raise exception 'service_role cannot invoke the task completion function';
  end if;
  if has_function_privilege('authenticated','public.nexus_claim_due_game_agent_tasks(integer)','execute')
     or has_function_privilege('anon','public.nexus_claim_due_game_agent_tasks(integer)','execute') then
    raise exception 'browser role can invoke the public task claim wrapper';
  end if;
  if not has_function_privilege('service_role','public.nexus_claim_due_game_agent_tasks(integer)','execute') then
    raise exception 'service_role cannot invoke the public task claim wrapper';
  end if;
  if has_function_privilege('authenticated','public.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute')
     or has_function_privilege('anon','public.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute') then
    raise exception 'browser role can invoke the public task completion wrapper';
  end if;
  if not has_function_privilege('service_role','public.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute') then
    raise exception 'service_role cannot invoke the public task completion wrapper';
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
-- Restore the monitor task after the user-pause test so the worker can claim it.
update public.nexus_game_agent_tasks
   set status='queued', enabled=true, next_run_at=now()
 where idempotency_key='user-a-monitor-0001';
insert into public.nexus_game_agent_tasks(user_id,game_slug,action,idempotency_key,user_approved,approved_at)
values
  ('33333333-3333-4333-8333-333333333333','demo-permitted','gameplay','server-created-task-0001',true,now()),
  ('33333333-3333-4333-8333-333333333333','demo-expired','read_status','expired-evidence-task-0001',false,null);
select set_config('request.jwt.claims','{"role":"service_role"}',false);
do $BODY$
declare leased_count integer; leased_status text; lease_attempts integer; expired_status text; active_lease uuid; finish_ok boolean;
begin
  select count(*) into leased_count from nexus_private.nexus_claim_due_game_agent_tasks(5);
  if leased_count <> 1 then raise exception 'lease RPC claimed % tasks; expected only one eligible read-only task', leased_count; end if;

  select status, attempts into leased_status, lease_attempts
    from public.nexus_game_agent_tasks where idempotency_key='user-a-monitor-0001';
  if leased_status <> 'leased' or lease_attempts <> 1 then
    raise exception 'eligible task was not atomically leased with attempt count 1';
  end if;

  update public.nexus_game_agent_tasks
     set lease_expires_at=now()-interval '1 minute'
   where idempotency_key='user-a-monitor-0001';
  select count(*) into leased_count from nexus_private.nexus_claim_due_game_agent_tasks(5);
  if leased_count <> 1 then raise exception 'expired lease was not recovered and re-leased'; end if;

  select attempts into lease_attempts from public.nexus_game_agent_tasks
    where idempotency_key='user-a-monitor-0001';
  if lease_attempts <> 2 then raise exception 'lease retry count was not incremented'; end if;

  select lease_token into active_lease from public.nexus_game_agent_tasks
    where idempotency_key='user-a-monitor-0001';
  select nexus_private.nexus_finish_game_agent_task(
    (select id from public.nexus_game_agent_tasks where idempotency_key='user-a-monitor-0001'),
    gen_random_uuid(), true, '{"snapshot":"stale-token"}'::jsonb, '', now()+interval '5 minutes', 60
  ) into finish_ok;
  if finish_ok then raise exception 'stale lease token was allowed to finish a task'; end if;

  select nexus_private.nexus_finish_game_agent_task(
    (select id from public.nexus_game_agent_tasks where idempotency_key='user-a-monitor-0001'),
    active_lease, true, '{"snapshot":"verified"}'::jsonb, '', now()+interval '5 minutes', 60
  ) into finish_ok;
  if not finish_ok then raise exception 'valid lease owner could not finish a task'; end if;

  if not exists (
    select 1 from public.nexus_game_agent_tasks
     where idempotency_key='user-a-monitor-0001'
       and status='queued' and lease_token is null and lease_expires_at is null
       and last_result->>'snapshot'='verified' and next_run_at > now()
  ) then raise exception 'successful monitor task was not safely rescheduled'; end if;

  select status into expired_status from public.nexus_game_agent_tasks
    where idempotency_key='expired-evidence-task-0001';
  if expired_status <> 'queued' then raise exception 'expired publisher evidence task was leased'; end if;

  if exists (select 1 from public.nexus_game_agent_tasks
    where idempotency_key='server-created-task-0001' and status='leased') then
    raise exception 'gameplay action was leased by the read-only task worker';
  end if;
end
$BODY$;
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


do $BODY$
declare cron_count integer; cron_schedule text; cron_command text;
begin
  select count(*), max(schedule), max(command)
    into cron_count, cron_schedule, cron_command
    from cron.job
   where jobname='nexus-game-agent-runner-every-five-minutes';
  if cron_count <> 1 then raise exception 'five-minute game-agent scheduler was not installed'; end if;
  if cron_schedule <> '*/5 * * * *' then raise exception 'game-agent scheduler interval is unexpected'; end if;
  if position('/functions/v1/nexus-game-agent-runner' in cron_command)=0
     or position('nexus_project_url' in cron_command)=0
     or position('nexus_ingest_secret' in cron_command)=0 then
    raise exception 'game-agent scheduler does not use the approved Vault-backed endpoint';
  end if;
  if exists (
    select 1 from public.nexus_game_agent_registry
     where game_slug='splinterlands-readonly'
       and (automation_status <> 'read_only'
         or permitted_actions <> array['read_status']::text[]
         or adapter_version <> 'splinterlands-balances-readonly-v1')
  ) then raise exception 'Splinterlands registry entry exceeds read-only scope'; end if;
end
$BODY$;
