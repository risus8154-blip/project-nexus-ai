-- Secure per-user game-agent credential storage and reward ledger.
-- Game API keys are stored only in Supabase Vault; plaintext is returned only
-- to service-role Edge Functions and is never exposed through the Data API.

create schema if not exists nexus_private;

create table if not exists nexus_private.nexus_game_agent_credentials (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null references public.nexus_game_agent_registry(game_slug) on delete restrict,
  external_agent_id text not null check (length(external_agent_id) between 1 and 180),
  vault_secret_id uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_slug)
);

alter table nexus_private.nexus_game_agent_credentials enable row level security;
alter table nexus_private.nexus_game_agent_credentials force row level security;
revoke all on nexus_private.nexus_game_agent_credentials from public, anon, authenticated, service_role;

create or replace function public.nexus_store_game_agent_credential(
  p_user_id uuid,
  p_game_slug text,
  p_external_agent_id text,
  p_api_key text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
  v_secret_name text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_user_id is null
    or p_game_slug !~ '^[a-z0-9][a-z0-9-]{1,79}$'
    or p_external_agent_id is null or length(p_external_agent_id) not between 1 and 180
    or p_api_key is null or length(p_api_key) not between 20 and 2048 then
    raise exception 'invalid game agent credential payload' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.nexus_game_agent_registry r
    where r.game_slug = p_game_slug
      and r.active = true
      and r.automation_status = 'permitted'
      and 'account_registration' = any(r.permitted_actions)
      and r.evidence_expires_at > clock_timestamp()
  ) then
    raise exception 'game account registration is not currently permitted' using errcode = '42501';
  end if;

  v_secret_name := 'nexus_game_agent_' || md5(p_user_id::text || ':' || p_game_slug);
  select c.vault_secret_id into v_secret_id
  from nexus_private.nexus_game_agent_credentials c
  where c.user_id = p_user_id and c.game_slug = p_game_slug
  for update;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(
      p_api_key,
      v_secret_name,
      'Encrypted NEXUS game agent API credential. Service-role access only.'
    );
  else
    perform vault.update_secret(
      v_secret_id,
      p_api_key,
      v_secret_name,
      'Encrypted NEXUS game agent API credential. Service-role access only.'
    );
  end if;

  insert into nexus_private.nexus_game_agent_credentials
    (user_id, game_slug, external_agent_id, vault_secret_id, created_at, updated_at)
  values
    (p_user_id, p_game_slug, p_external_agent_id, v_secret_id, now(), now())
  on conflict (user_id, game_slug) do update
    set external_agent_id = excluded.external_agent_id,
        vault_secret_id = excluded.vault_secret_id,
        updated_at = now();
end;
$$;

create or replace function public.nexus_get_game_agent_credential(
  p_user_id uuid,
  p_game_slug text
) returns table(external_agent_id text, api_key text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_user_id is null or p_game_slug !~ '^[a-z0-9][a-z0-9-]{1,79}$' then
    raise exception 'invalid game credential lookup' using errcode = '22023';
  end if;
  return query
    select c.external_agent_id, d.decrypted_secret
    from nexus_private.nexus_game_agent_credentials c
    join vault.decrypted_secrets d on d.id = c.vault_secret_id
    where c.user_id = p_user_id and c.game_slug = p_game_slug
    limit 1;
end;
$$;

revoke all on function public.nexus_store_game_agent_credential(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.nexus_get_game_agent_credential(uuid,text) from public, anon, authenticated;
grant execute on function public.nexus_store_game_agent_credential(uuid,text,text,text) to service_role;
grant execute on function public.nexus_get_game_agent_credential(uuid,text) to service_role;

create table if not exists public.nexus_game_reward_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null references public.nexus_game_agent_registry(game_slug) on delete restrict,
  external_event_id text not null check (length(external_event_id) between 1 and 180),
  asset_symbol text not null check (asset_symbol ~ '^[A-Z0-9._-]{1,24}$'),
  amount numeric(38,18) not null check (amount >= 0),
  reward_kind text not null check (length(reward_kind) between 1 and 80),
  reward_status text not null check (reward_status in ('observed','locked','withdrawable','claimed','reversed')),
  tx_hash text check (tx_hash is null or tx_hash ~ '^[a-fA-F0-9]{32,128}$'),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, game_slug, external_event_id)
);

create index if not exists nexus_game_reward_events_user_observed_idx
  on public.nexus_game_reward_events (user_id, observed_at desc);
create index if not exists nexus_game_reward_events_game_observed_idx
  on public.nexus_game_reward_events (game_slug, observed_at desc);

alter table public.nexus_game_reward_events enable row level security;
alter table public.nexus_game_reward_events force row level security;
drop policy if exists nexus_game_reward_events_select_own on public.nexus_game_reward_events;
create policy nexus_game_reward_events_select_own
  on public.nexus_game_reward_events for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete, truncate, references, trigger on public.nexus_game_reward_events from anon, authenticated;
grant select on public.nexus_game_reward_events to authenticated;
grant all on public.nexus_game_reward_events to service_role;

-- Allow the scheduler to claim actions only when the registry explicitly permits
-- them. Non-read-only actions must also carry recorded user approval.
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

revoke all on function nexus_private.nexus_claim_due_game_agent_tasks(integer) from public, anon, authenticated;
grant execute on function nexus_private.nexus_claim_due_game_agent_tasks(integer) to service_role;
