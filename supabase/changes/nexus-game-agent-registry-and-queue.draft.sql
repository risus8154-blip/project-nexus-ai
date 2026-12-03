-- DRAFT ONLY — NEXUS game-agent registry and per-user task queue.
-- Not applied to production. Review and validate before any deployment.
begin;

create table if not exists public.nexus_game_agent_registry (
  game_slug text primary key check (game_slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  game_name text not null check (length(game_name) between 1 and 120),
  official_domain text not null check (official_domain ~ '^[a-z0-9.-]+$'),
  official_terms_url text not null check (official_terms_url ~ '^https://'),
  official_api_docs_url text check (official_api_docs_url is null or official_api_docs_url ~ '^https://'),
  automation_status text not null default 'unverified'
    check (automation_status in ('unverified','read_only','permitted','prohibited','expired')),
  permitted_actions text[] not null default '{}'
    check (permitted_actions <@ array['read_status','gameplay','account_registration','claim_rewards']::text[]),
  evidence jsonb not null default '{}'::jsonb
    check (jsonb_typeof(evidence) = 'object'),
  evidence_checked_at timestamptz,
  evidence_expires_at timestamptz,
  adapter_version text,
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint nexus_game_agent_registry_evidence_window
    check (evidence_expires_at is null or evidence_checked_at is null or evidence_expires_at > evidence_checked_at),
  constraint nexus_game_agent_registry_permitted_requires_evidence
    check (automation_status <> 'permitted' or
      (official_api_docs_url is not null and evidence_checked_at is not null
       and evidence_expires_at is not null and cardinality(permitted_actions) > 0))
);

create index if not exists idx_nexus_game_agent_registry_active
  on public.nexus_game_agent_registry(automation_status, updated_at desc)
  where active = true;

alter table public.nexus_game_agent_registry enable row level security;
drop policy if exists "Authenticated users can read game agent registry" on public.nexus_game_agent_registry;
create policy "Authenticated users can read game agent registry"
  on public.nexus_game_agent_registry for select to authenticated using (true);
grant select on public.nexus_game_agent_registry to authenticated;
grant all on public.nexus_game_agent_registry to service_role;


-- Seed only the verified public read-only Splinterlands balance adapter.
-- The official API docs expose GET /players/balances; no login, battle,
-- transaction, reward-claim or account-registration endpoint is called here.
insert into public.nexus_game_agent_registry (
  game_slug, game_name, official_domain, official_terms_url,
  official_api_docs_url, automation_status, permitted_actions, evidence,
  evidence_checked_at, evidence_expires_at, adapter_version, active
) values (
  'splinterlands-readonly', 'Splinterlands (public balance monitor)',
  'splinterlands.com',
  'https://support.splinterlands.com/hc/en-us/articles/4412517301140-Terms-of-Service',
  'https://api.splinterlands.com/doc/',
  'read_only', array['read_status']::text[],
  jsonb_build_object(
    'scope', 'public player balance GET endpoint only; no active-battle data or gameplay actions',
    'api_reference', 'https://support.splinterlands.com/hc/en-us/articles/10038260640916-Available-APIs',
    'terms_review', 'https://support.splinterlands.com/hc/en-us/articles/4412517301140-Terms-of-Service',
    'review_note', 'Official API documentation lists public player endpoints. Terms prohibit automated account creation and automated play in specified formats; this adapter does neither.'
  ),
  now(), now() + interval '30 days',
  'splinterlands-balances-readonly-v1', true
)
on conflict (game_slug) do update set
  game_name = excluded.game_name,
  official_domain = excluded.official_domain,
  official_terms_url = excluded.official_terms_url,
  official_api_docs_url = excluded.official_api_docs_url,
  automation_status = excluded.automation_status,
  permitted_actions = excluded.permitted_actions,
  evidence = excluded.evidence,
  evidence_checked_at = excluded.evidence_checked_at,
  evidence_expires_at = excluded.evidence_expires_at,
  adapter_version = excluded.adapter_version,
  active = excluded.active,
  updated_at = now();

create table if not exists public.nexus_game_agent_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null references public.nexus_game_agent_registry(game_slug) on delete restrict,
  action text not null check (action in ('read_status','gameplay','account_registration','claim_rewards')),
  status text not null default 'queued'
    check (status in ('queued','leased','paused','completed','failed','cancelled')),
  enabled boolean not null default true,
  user_approved boolean not null default false,
  approved_at timestamptz,
  scheduled_at timestamptz not null default now(),
  next_run_at timestamptz not null default now(),
  lease_expires_at timestamptz,
  lease_token uuid,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 4 check (max_attempts between 1 and 8),
  idempotency_key text not null check (length(idempotency_key) between 8 and 160),
  last_error text not null default '' check (length(last_error) <= 1000),
  task_config jsonb not null default '{}'::jsonb check (jsonb_typeof(task_config) = 'object'),
  last_result jsonb not null default '{}'::jsonb check (jsonb_typeof(last_result) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key),
  constraint nexus_game_agent_tasks_lease_consistency
    check (
      (status = 'leased' and lease_expires_at is not null and lease_token is not null)
      or (status <> 'leased' and lease_expires_at is null and lease_token is null)
    ),
  constraint nexus_game_agent_tasks_approval_consistency
    check (user_approved = (approved_at is not null))
);

create index if not exists idx_nexus_game_agent_tasks_due
  on public.nexus_game_agent_tasks(next_run_at, created_at)
  where enabled = true and status = 'queued';
create index if not exists idx_nexus_game_agent_tasks_owner
  on public.nexus_game_agent_tasks(user_id, updated_at desc);
create index if not exists idx_nexus_game_agent_tasks_expired_leases
  on public.nexus_game_agent_tasks(lease_expires_at)
  where status = 'leased';

alter table public.nexus_game_agent_tasks enable row level security;
drop policy if exists "Users can read own game agent tasks" on public.nexus_game_agent_tasks;
create policy "Users can read own game agent tasks"
  on public.nexus_game_agent_tasks for select to authenticated
  using ((select auth.uid()) = user_id);

-- Client-created jobs are restricted to read-only monitoring. Action jobs are
-- service-created only after the server re-checks current publisher evidence.
drop policy if exists "Users can create own read-only game monitor tasks" on public.nexus_game_agent_tasks;
create policy "Users can create own read-only game monitor tasks"
  on public.nexus_game_agent_tasks for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and action = 'read_status'
    and status = 'queued'
    and enabled = true
    and user_approved = false
    and approved_at is null
    and lease_token is null
    and lease_expires_at is null
    and attempts = 0
  );

-- Users may pause or cancel only their own read-only monitor tasks. They
-- cannot turn a monitor into a gameplay/registration/reward action.
drop policy if exists "Users can manage own read-only monitor tasks" on public.nexus_game_agent_tasks;
create policy "Users can manage own read-only monitor tasks"
  on public.nexus_game_agent_tasks for update to authenticated
  using ((select auth.uid()) = user_id and action = 'read_status')
  with check (
    (select auth.uid()) = user_id
    and action = 'read_status'
    and status in ('queued','paused','cancelled')
    and lease_token is null
    and lease_expires_at is null
    and user_approved = false
    and approved_at is null
  );

grant select, insert, update on public.nexus_game_agent_tasks to authenticated;
grant all on public.nexus_game_agent_tasks to service_role;

-- Internal atomic lease API. Only the server-side service role can call it.
-- It leases read-only monitor tasks; no third-party gameplay is executed here.
create schema if not exists nexus_private;
revoke all on schema nexus_private from public, anon, authenticated;
grant usage on schema nexus_private to service_role;

create or replace function nexus_private.nexus_claim_due_game_agent_tasks(p_limit integer default 5)
returns setof public.nexus_game_agent_tasks
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  -- Recover timed-out leases; attempts remain bounded by max_attempts.
  update public.nexus_game_agent_tasks as t
     set status = case when t.attempts >= t.max_attempts then 'failed' else 'queued' end,
         lease_expires_at = null,
         lease_token = null,
         next_run_at = greatest(t.next_run_at, clock_timestamp()),
         last_error = 'Previous worker lease expired.',
         updated_at = clock_timestamp()
   where t.status = 'leased'
     and t.lease_expires_at <= clock_timestamp();

  return query
  with due as (
    select t.id
      from public.nexus_game_agent_tasks as t
      join public.nexus_game_agent_registry as r
        on r.game_slug = t.game_slug
     where t.enabled = true
       and t.status = 'queued'
       and t.action = 'read_status'
       and t.action = any(r.permitted_actions)
       and t.next_run_at <= clock_timestamp()
       and t.attempts < t.max_attempts
       and r.active = true
       and r.automation_status in ('read_only','permitted')
       and r.official_api_docs_url is not null
       and r.evidence_checked_at is not null
       and r.evidence_expires_at > clock_timestamp()
       and r.adapter_version is not null
     order by t.next_run_at, t.created_at
     for update of t skip locked
     limit least(greatest(coalesce(p_limit, 5), 1), 10)
  )
  update public.nexus_game_agent_tasks as t
     set status = 'leased',
         lease_expires_at = clock_timestamp() + interval '2 minutes',
         lease_token = gen_random_uuid(),
         attempts = t.attempts + 1,
         updated_at = clock_timestamp()
    from due
   where t.id = due.id
  returning t.*;
end;
$fn$;

revoke all on function nexus_private.nexus_claim_due_game_agent_tasks(integer) from public, anon, authenticated;
grant execute on function nexus_private.nexus_claim_due_game_agent_tasks(integer) to service_role;

-- Finish a leased task only when the caller still owns its lease token.
-- A successful monitor can be rescheduled; failures retry with bounded delay.
create or replace function nexus_private.nexus_finish_game_agent_task(
  p_task_id uuid,
  p_lease_token uuid,
  p_success boolean,
  p_result jsonb default '{}'::jsonb,
  p_error text default '',
  p_next_run_at timestamptz default null,
  p_retry_delay_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  changed_rows integer;
  safe_result jsonb := coalesce(p_result, '{}'::jsonb);
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_task_id is null or p_lease_token is null or p_success is null then
    return false;
  end if;
  if jsonb_typeof(safe_result) <> 'object' or octet_length(safe_result::text) > 8192 then
    raise exception 'task result must be an object no larger than 8 KiB';
  end if;

  update public.nexus_game_agent_tasks as t
     set status = case
           when p_success and p_next_run_at is not null then 'queued'
           when p_success then 'completed'
           when t.attempts < t.max_attempts then 'queued'
           else 'failed'
         end,
         enabled = case when p_success and p_next_run_at is null then false else t.enabled end,
         next_run_at = case
           when p_success and p_next_run_at is not null then p_next_run_at
           when not p_success and t.attempts < t.max_attempts then
             clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_retry_delay_seconds, 60), 30), 3600))
           else t.next_run_at
         end,
         lease_expires_at = null,
         lease_token = null,
         last_result = case when p_success then safe_result else t.last_result end,
         last_error = case when p_success then '' else left(coalesce(nullif(p_error, ''), 'Worker task failed.'), 1000) end,
         updated_at = clock_timestamp()
   where t.id = p_task_id
     and t.status = 'leased'
     and t.lease_token = p_lease_token;

  get diagnostics changed_rows = row_count;
  return changed_rows = 1;
end;
$fn$;

revoke all on function nexus_private.nexus_finish_game_agent_task(uuid, uuid, boolean, jsonb, text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function nexus_private.nexus_finish_game_agent_task(uuid, uuid, boolean, jsonb, text, timestamptz, integer)
  to service_role;


-- PostgREST exposes public by default, not nexus_private. These invoker
-- wrappers expose only the RPC names to service_role; they do not grant
-- schema usage or function execution to browser roles.
create or replace function public.nexus_claim_due_game_agent_tasks(p_limit integer default 5)
returns setof public.nexus_game_agent_tasks
language sql
security invoker
set search_path = ''
as $fn$
  select * from nexus_private.nexus_claim_due_game_agent_tasks(p_limit);
$fn$;

revoke all on function public.nexus_claim_due_game_agent_tasks(integer)
  from public, anon, authenticated;
grant execute on function public.nexus_claim_due_game_agent_tasks(integer)
  to service_role;

create or replace function public.nexus_finish_game_agent_task(
  p_task_id uuid,
  p_lease_token uuid,
  p_success boolean,
  p_result jsonb default '{}'::jsonb,
  p_error text default '',
  p_next_run_at timestamptz default null,
  p_retry_delay_seconds integer default 60
)
returns boolean
language sql
security invoker
set search_path = ''
as $fn$
  select nexus_private.nexus_finish_game_agent_task(
    p_task_id,p_lease_token,p_success,p_result,p_error,p_next_run_at,p_retry_delay_seconds
  );
$fn$;

revoke all on function public.nexus_finish_game_agent_task(uuid, uuid, boolean, jsonb, text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.nexus_finish_game_agent_task(uuid, uuid, boolean, jsonb, text, timestamptz, integer)
  to service_role;

-- Invoke the read-only task runner every five minutes using the existing
-- Vault-managed project URL and server secret. The function must be deployed
-- with verify_jwt=false and withSupabase({ auth: ["secret"] }).
select cron.schedule(
  'nexus-game-agent-runner-every-five-minutes',
  '*/5 * * * *',
  $cron$
    select net.http_post(
      url := (
        select decrypted_secret from vault.decrypted_secrets
        where name = 'nexus_project_url' limit 1
      ) || '/functions/v1/nexus-game-agent-runner',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (
          select decrypted_secret from vault.decrypted_secrets
          where name = 'nexus_ingest_secret' limit 1
        )
      ),
      body := '{"action":"run","trigger":"scheduled"}'::jsonb,
      timeout_milliseconds := 20000
    );
  $cron$
);

commit;
