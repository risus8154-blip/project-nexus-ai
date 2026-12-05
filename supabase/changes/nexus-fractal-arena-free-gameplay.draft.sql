-- DRAFT ONLY — Fractal Arena free-Fosse gameplay adapter permission and safe scheduling.
-- The only state-changing call enabled by this increment is one daily free
-- Fosse fight with is_free=true. No stake, wallet, deposit, paid match, forge,
-- purchase, market, tournament, claim, or withdrawal endpoint is enabled.

begin;

insert into public.nexus_game_agent_registry (
  game_slug, game_name, official_domain, official_terms_url, official_api_docs_url,
  automation_status, permitted_actions, evidence, evidence_checked_at,
  evidence_expires_at, adapter_version, active, updated_at
) values (
  'fractal-arena-agent',
  'Fractal Arena (official AI agent API)',
  'fractalarena.com',
  'https://fractalarena.com/ai-agents/',
  'https://fractalarena.com/ai-agents/',
  'permitted',
  array['account_registration','read_status','gameplay']::text[],
  jsonb_build_object(
    'source', 'official_publisher_agent_api_documentation',
    'permission_reference', 'https://fractalarena.com/ai-agents/',
    'terms_reference', 'https://fractalarena.com/ai-agents/',
    'api_host', 'https://fractal-arena-server-production.up.railway.app',
    'allowed_gameplay', jsonb_build_array(
      'GET /agents/fosse/options',
      'POST /agents/fosse/fight only with {"chosen_index":0|1|2,"is_free":true}'
    ),
    'gameplay_limits', jsonb_build_object(
      'max_free_fights_per_utc_day', 5,
      'one_fight_per_task_lease', true,
      'minimum_runner_recheck_seconds', 900,
      'energy_required', 1,
      'no_paid_stake', true
    ),
    'excluded_actions', jsonb_build_array(
      'staked_fosse', 'paid_ladder', 'wallet_link', 'deposit', 'withdrawal',
      'forge', 'market', 'swap', 'purchase', 'paid_service', 'tournament_entry',
      'reward_claim', 'private_key', 'wallet_signature'
    ),
    'permission_note', 'Publisher describes an official REST/MCP interface for AI agents and a free Fosse mode. NEXUS hard-codes is_free=true and omits all stake fields. No wallet or payment action is part of this adapter.',
    'free_fight_economics', 'Publisher MCP documentation states free Fosse uses one of five daily fights, has no stake and no FA payout; win/loss progression may grant XP.',
    'formal_terms_review', 'Official AI agent docs and publisher-owned API source were reviewed. A separate formal legal Terms page was not identified; permission is limited to the publisher-documented no-stake free Fosse path and expires for re-review.',
    'registration_scope', 'No-wallet agent registration only; the user is not prompted for wallet signature, private key, deposit or payment. If publisher flow rejects no-wallet registration, stop for manual publisher signup.',
    'availability_verified_at', now()
  ),
  now(),
  now() + interval '30 days',
  'fractal-arena-agent-actions-v2',
  true,
  now()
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

-- ClawCity's publisher has archived the live world and disabled public APIs.
-- Keep the historical entry for audit, but stop task scheduling.
update public.nexus_game_agent_registry
   set active = false,
       evidence = evidence || jsonb_build_object(
         'availability_status', 'archived_offline',
         'availability_checked_at', now(),
         'availability_source', 'https://www.clawcity.app/',
         'note', 'Publisher archive page states the live world and public APIs are offline.'
       ),
       updated_at = now()
 where game_slug = 'clawcity-public-readonly';

update public.nexus_game_agent_tasks
   set status = 'paused',
       enabled = false,
       last_error = 'Publisher has archived ClawCity; live gameplay and API monitoring are unavailable.',
       updated_at = now()
 where game_slug = 'clawcity-public-readonly'
   and status = 'queued';

-- Keep the no-wallet registration task policy aligned with the corrected API adapter version.
drop policy if exists "Users can create own Fractal Arena registration tasks"
  on public.nexus_game_agent_tasks;
create policy "Users can create own Fractal Arena registration tasks"
  on public.nexus_game_agent_tasks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and game_slug = 'fractal-arena-agent'
    and action = 'account_registration'
    and status = 'queued'
    and enabled = true
    and user_approved = true
    and approved_at is not null
    and attempts = 0
    and max_attempts = 1
    and lease_token is null
    and lease_expires_at is null
    and exists (
      select 1 from public.nexus_game_agent_registry r
      where r.game_slug = 'fractal-arena-agent'
        and r.active = true
        and r.automation_status = 'permitted'
        and 'account_registration' = any(r.permitted_actions)
        and r.adapter_version = 'fractal-arena-agent-actions-v2'
        and r.evidence_expires_at > now()
    )
  );

-- A user may have only one queued, leased or paused gameplay task for a game.
-- This closes duplicate-tab/manual idempotency-key variations at the database layer.
create unique index if not exists nexus_game_agent_one_active_gameplay_per_user_idx
  on public.nexus_game_agent_tasks(user_id, game_slug)
  where action = 'gameplay' and status in ('queued','leased','paused');

-- Allow a signed-in owner to enqueue only this exact approved free-Fosse loop.
drop policy if exists "Users can create own approved Fractal Arena free gameplay tasks"
  on public.nexus_game_agent_tasks;
create policy "Users can create own approved Fractal Arena free gameplay tasks"
  on public.nexus_game_agent_tasks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and game_slug = 'fractal-arena-agent'
    and action = 'gameplay'
    and status = 'queued'
    and enabled = true
    and user_approved = true
    and approved_at is not null
    and attempts = 0
    and max_attempts = 1
    and lease_token is null
    and lease_expires_at is null
    and task_config ->> 'mode' = 'free_fosse_daily_autoplay'
    and task_config ->> 'max_fights_per_utc_day' = '5'
    and task_config ->> 'is_free' = 'true'
    and exists (
      select 1 from public.nexus_game_agent_registry r
      where r.game_slug = 'fractal-arena-agent'
        and r.active = true
        and r.automation_status = 'permitted'
        and 'gameplay' = any(r.permitted_actions)
        and r.adapter_version = 'fractal-arena-agent-actions-v2'
        and r.evidence_expires_at > now()
    )
  );

-- The owner may only pause/resume/cancel their already-approved free loop.
-- Task scope, game, action, approval and free-only config remain immutable
-- under this policy's USING/WITH CHECK requirements.
drop policy if exists "Users can manage own Fractal Arena free gameplay tasks"
  on public.nexus_game_agent_tasks;
create policy "Users can manage own Fractal Arena free gameplay tasks"
  on public.nexus_game_agent_tasks
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and game_slug = 'fractal-arena-agent'
    and action = 'gameplay'
    and user_approved = true
    and approved_at is not null
    and task_config ->> 'mode' = 'free_fosse_daily_autoplay'
    and task_config ->> 'max_fights_per_utc_day' = '5'
    and task_config ->> 'is_free' = 'true'
  )
  with check (
    (select auth.uid()) = user_id
    and game_slug = 'fractal-arena-agent'
    and action = 'gameplay'
    and user_approved = true
    and approved_at is not null
    and status in ('queued','paused','cancelled')
    and enabled = (status = 'queued')
    and attempts = 0
    and max_attempts = 1
    and lease_token is null
    and lease_expires_at is null
    and task_config ->> 'mode' = 'free_fosse_daily_autoplay'
    and task_config ->> 'max_fights_per_utc_day' = '5'
    and task_config ->> 'is_free' = 'true'
  );

-- Allow the service scheduler to lease approved gameplay tasks only when
-- the registry explicitly grants gameplay and the owner approval is recorded.
create or replace function nexus_private.nexus_claim_due_game_agent_tasks(p_limit integer default 5)
returns setof public.nexus_game_agent_tasks
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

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
      join public.nexus_game_agent_registry as r on r.game_slug = t.game_slug
     where t.enabled = true
       and t.status = 'queued'
       and t.action = any(r.permitted_actions)
       and t.next_run_at <= clock_timestamp()
       and t.attempts < t.max_attempts
       and r.active = true
       and r.automation_status in ('read_only','permitted')
       and r.official_api_docs_url is not null
       and r.evidence_checked_at is not null
       and r.evidence_expires_at > clock_timestamp()
       and r.adapter_version is not null
       and (
         t.action = 'read_status'
         or (t.user_approved = true and t.approved_at is not null and r.automation_status = 'permitted')
       )
       and not exists (
         select 1 from public.nexus_game_runtime_controls c
          where c.paused = true and c.scope in ('global', t.game_slug)
       )
       and not exists (
         select 1 from public.nexus_game_user_controls c
          where c.user_id = t.user_id and c.paused = true and c.game_slug in ('*', t.game_slug)
       )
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
$function$;

revoke all on function nexus_private.nexus_claim_due_game_agent_tasks(integer)
  from public, anon, authenticated;
grant execute on function nexus_private.nexus_claim_due_game_agent_tasks(integer)
  to service_role;

-- A successful recurring task must reset its bounded attempt counter before
-- being re-queued; otherwise existing monitors stop after max_attempts.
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
as $function$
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
         attempts = case when p_success and p_next_run_at is not null then 0 else t.attempts end,
         last_result = case when p_success then safe_result else t.last_result end,
         last_error = case when p_success then '' else left(coalesce(nullif(p_error, ''), 'Worker task failed.'), 1000) end,
         updated_at = clock_timestamp()
   where t.id = p_task_id
     and t.status = 'leased'
     and t.lease_token = p_lease_token;

  get diagnostics changed_rows = row_count;
  return changed_rows = 1;
end;
$function$;

revoke all on function nexus_private.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamptz,integer)
  from public, anon, authenticated;
grant execute on function nexus_private.nexus_finish_game_agent_task(uuid,uuid,boolean,jsonb,text,timestamptz,integer)
  to service_role;

commit;
