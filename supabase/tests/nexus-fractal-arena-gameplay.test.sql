-- Runs after nexus-game-agent-registry-and-queue.draft.sql and
-- nexus-fractal-arena-free-gameplay.draft.sql on disposable PostgreSQL only.
insert into auth.users(id) values
  ('55555555-5555-4555-8555-555555555555'),
  ('66666666-6666-4666-8666-666666666666');

do $$
begin
  if not exists (
    select 1 from public.nexus_game_agent_registry
    where game_slug='fractal-arena-agent'
      and active=true
      and automation_status='permitted'
      and 'gameplay'=any(permitted_actions)
      and adapter_version='fractal-arena-agent-actions-v2'
  ) then raise exception 'Fractal Arena free gameplay permission was not installed'; end if;
  if exists (
    select 1 from public.nexus_game_agent_registry
    where game_slug='clawcity-public-readonly' and active=true
  ) then raise exception 'Archived ClawCity monitor remains active'; end if;
end $$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);

insert into public.nexus_game_agent_tasks(
  user_id,game_slug,action,status,enabled,user_approved,approved_at,
  attempts,max_attempts,idempotency_key,task_config
) values (
  '55555555-5555-4555-8555-555555555555',
  'fractal-arena-agent','gameplay','queued',true,true,now(),
  0,1,'fractal-free-fosse-test-0001',
  '{"mode":"free_fosse_daily_autoplay","max_fights_per_utc_day":5,"is_free":true}'::jsonb
);

do $$
begin
  begin
    insert into public.nexus_game_agent_tasks(
      user_id,game_slug,action,status,enabled,user_approved,approved_at,
      attempts,max_attempts,idempotency_key,task_config
    ) values (
      '55555555-5555-4555-8555-555555555555',
      'fractal-arena-agent','gameplay','queued',true,true,now(),
      0,1,'fractal-staked-fosse-test-01',
      '{"mode":"staked_fosse","max_fights_per_utc_day":5,"is_free":false,"bet_tier":"bronze"}'::jsonb
    );
    raise exception 'staked Fosse task was accepted by the free-only RLS policy';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.nexus_game_agent_tasks(
      user_id,game_slug,action,status,enabled,user_approved,approved_at,
      attempts,max_attempts,idempotency_key,task_config
    ) values (
      '55555555-5555-4555-8555-555555555555',
      'fractal-arena-agent','gameplay','queued',true,true,now(),
      0,1,'fractal-free-fosse-duplicate-key',
      '{"mode":"free_fosse_daily_autoplay","max_fights_per_utc_day":5,"is_free":true}'::jsonb
    );
    raise exception 'a second active gameplay task was accepted for the same owner and game';
  exception when unique_violation then null;
  end;


  begin
    insert into public.nexus_game_agent_tasks(
      user_id,game_slug,action,status,enabled,user_approved,approved_at,
      attempts,max_attempts,idempotency_key,task_config
    ) values (
      '55555555-5555-4555-8555-555555555555',
      'fractal-arena-agent','gameplay','queued',true,true,now(),
      0,1,'fractal-free-quota-bypass-01',
      '{"mode":"free_fosse_daily_autoplay","max_fights_per_utc_day":50,"is_free":true}'::jsonb
    );
    raise exception 'more than five daily free Fosse fights were accepted';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.nexus_game_agent_tasks(
      user_id,game_slug,action,status,enabled,user_approved,approved_at,
      attempts,max_attempts,idempotency_key,task_config
    ) values (
      '66666666-6666-4666-8666-666666666666',
      'fractal-arena-agent','gameplay','queued',true,true,now(),
      0,1,'fractal-cross-user-gameplay-01',
      '{"mode":"free_fosse_daily_autoplay","max_fights_per_utc_day":5,"is_free":true}'::jsonb
    );
    raise exception 'cross-user gameplay task insert was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

update public.nexus_game_agent_tasks
   set status='paused', enabled=false
 where idempotency_key='fractal-free-fosse-test-0001';
do $$
begin
  if not exists (select 1 from public.nexus_game_agent_tasks where idempotency_key='fractal-free-fosse-test-0001' and status='paused' and enabled=false) then
    raise exception 'owner could not pause their own free gameplay task';
  end if;
end $$;
update public.nexus_game_agent_tasks
   set status='queued', enabled=true, next_run_at=now()
 where idempotency_key='fractal-free-fosse-test-0001';
commit;

set role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',false);

do $$
declare
  leased_count integer;
  v_task_id uuid;
  v_lease_token uuid;
  finish_ok boolean;
  attempts_now integer;
  task_status text;
begin
  select count(*) into leased_count from nexus_private.nexus_claim_due_game_agent_tasks(5);
  if leased_count <> 1 then raise exception 'expected exactly one approved free gameplay task to be leased; got %', leased_count; end if;

  select t.id, t.lease_token into v_task_id, v_lease_token
    from public.nexus_game_agent_tasks as t
   where t.idempotency_key='fractal-free-fosse-test-0001';
  if v_task_id is null or v_lease_token is null then raise exception 'free gameplay task did not receive a lease'; end if;

  select nexus_private.nexus_finish_game_agent_task(
    v_task_id, v_lease_token, true,
    '{"outcome":"free_fosse_fight_completed","is_free":true}'::jsonb,
    '', now()+interval '15 minutes', 300
  ) into finish_ok;
  if not finish_ok then raise exception 'valid free gameplay lease could not be finished'; end if;

  select status, attempts into task_status, attempts_now
    from public.nexus_game_agent_tasks where id=v_task_id;
  if task_status <> 'queued' or attempts_now <> 0 then
    raise exception 'successful recurring free gameplay task must reset attempts and requeue safely';
  end if;
  if not exists (select 1 from public.nexus_game_agent_tasks where id=v_task_id and last_result->>'is_free'='true') then
    raise exception 'free-only result evidence was not stored';
  end if;

  update public.nexus_game_agent_tasks set next_run_at=now() where id=v_task_id;
  select count(*) into leased_count from nexus_private.nexus_claim_due_game_agent_tasks(5);
  if leased_count <> 1 then raise exception 'recurring free gameplay task did not re-lease after a successful cycle'; end if;

  select lease_token into v_lease_token from public.nexus_game_agent_tasks where id=v_task_id;
  select nexus_private.nexus_finish_game_agent_task(
    v_task_id, v_lease_token, false, '{}'::jsonb,
    'provider request outcome was uncertain; do not retry a state-changing match', null, 300
  ) into finish_ok;
  if not finish_ok then raise exception 'failed free gameplay lease was not recorded'; end if;

  select status into task_status from public.nexus_game_agent_tasks where id=v_task_id;
  if task_status <> 'failed' then raise exception 'one-attempt gameplay failure must fail closed without automatic replay'; end if;

  if has_function_privilege('authenticated','nexus_private.nexus_claim_due_game_agent_tasks(integer)','execute') then
    raise exception 'authenticated role can claim gameplay tasks directly';
  end if;
  if has_function_privilege('authenticated','nexus_private.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamp with time zone,integer)','execute') then
    raise exception 'authenticated role can finish gameplay tasks directly';
  end if;
end $$;

reset role;
delete from auth.users where id='55555555-5555-4555-8555-555555555555';
delete from auth.users where id='66666666-6666-4666-8666-666666666666';
