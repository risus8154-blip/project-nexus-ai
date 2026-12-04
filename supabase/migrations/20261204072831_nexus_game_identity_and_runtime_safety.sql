
create schema if not exists nexus_private;
revoke all on schema nexus_private from public, anon, authenticated;
grant usage on schema nexus_private to service_role;

create table if not exists public.nexus_game_account_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null references public.nexus_game_agent_registry(game_slug) on delete cascade,
  provider_subject text not null check (length(provider_subject) between 1 and 255),
  display_name text not null default '' check (length(display_name) <= 120),
  provider_scopes text[] not null default '{}',
  link_status text not null default 'linked' check (link_status in ('linked','revoked','expired','error')),
  linked_at timestamptz not null default now(),
  last_verified_at timestamptz,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, game_slug),
  unique (game_slug, provider_subject)
);
create index if not exists idx_nexus_game_account_links_owner
  on public.nexus_game_account_links(user_id, updated_at desc);
alter table public.nexus_game_account_links enable row level security;
revoke all on public.nexus_game_account_links from anon, authenticated;
grant select on public.nexus_game_account_links to authenticated;
grant all on public.nexus_game_account_links to service_role;
drop policy if exists nexus_game_account_links_select_own on public.nexus_game_account_links;
create policy nexus_game_account_links_select_own
  on public.nexus_game_account_links for select to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.nexus_game_runtime_controls (
  scope text primary key check (scope = 'global' or scope ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  paused boolean not null default false,
  pause_reason text not null default '' check (length(pause_reason) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.nexus_game_runtime_controls(scope,paused,pause_reason)
values ('global',false,'')
on conflict (scope) do nothing;
alter table public.nexus_game_runtime_controls enable row level security;
revoke all on public.nexus_game_runtime_controls from anon, authenticated;
grant all on public.nexus_game_runtime_controls to service_role;

create table if not exists public.nexus_game_user_controls (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null check (game_slug = '*' or game_slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  paused boolean not null default false,
  pause_reason text not null default '' check (length(pause_reason) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_slug)
);
alter table public.nexus_game_user_controls enable row level security;
revoke all on public.nexus_game_user_controls from anon, authenticated;
grant select, insert, update on public.nexus_game_user_controls to authenticated;
grant all on public.nexus_game_user_controls to service_role;
drop policy if exists nexus_game_user_controls_select_own on public.nexus_game_user_controls;
create policy nexus_game_user_controls_select_own
  on public.nexus_game_user_controls for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists nexus_game_user_controls_insert_own on public.nexus_game_user_controls;
create policy nexus_game_user_controls_insert_own
  on public.nexus_game_user_controls for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists nexus_game_user_controls_update_own on public.nexus_game_user_controls;
create policy nexus_game_user_controls_update_own
  on public.nexus_game_user_controls for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists nexus_private.nexus_game_oauth_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null references public.nexus_game_agent_registry(game_slug) on delete cascade,
  state_hash text not null unique check (state_hash ~ '^[a-f0-9]{64}$'),
  pkce_verifier_ciphertext text not null,
  redirect_uri text not null check (redirect_uri ~ '^https://'),
  scopes text[] not null default '{}',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_nexus_game_oauth_transactions_expiry
  on nexus_private.nexus_game_oauth_transactions(expires_at);

create table if not exists nexus_private.nexus_game_oauth_tokens (
  link_id uuid primary key references public.nexus_game_account_links(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token_ciphertext text not null,
  refresh_token_ciphertext text,
  token_type text not null default 'Bearer' check (length(token_type) <= 40),
  scopes text[] not null default '{}',
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists idx_nexus_game_oauth_tokens_owner
  on nexus_private.nexus_game_oauth_tokens(user_id);

alter table nexus_private.nexus_game_oauth_transactions enable row level security;
alter table nexus_private.nexus_game_oauth_tokens enable row level security;
revoke all on nexus_private.nexus_game_oauth_transactions from public, anon, authenticated;
revoke all on nexus_private.nexus_game_oauth_tokens from public, anon, authenticated;
grant all on nexus_private.nexus_game_oauth_transactions to service_role;
grant all on nexus_private.nexus_game_oauth_tokens to service_role;

create table if not exists nexus_private.nexus_game_agent_events (
  id bigint generated always as identity primary key,
  task_id uuid references public.nexus_game_agent_tasks(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  game_slug text,
  event_type text not null check (event_type in ('queued','leased','progress','succeeded','retry_scheduled','paused','blocked','failed','cancelled')),
  progress_percent integer check (progress_percent between 0 and 100),
  summary text not null default '' check (length(summary) <= 500),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 4096),
  created_at timestamptz not null default now()
);
create index if not exists idx_nexus_game_agent_events_task_time
  on nexus_private.nexus_game_agent_events(task_id, created_at desc);
create index if not exists idx_nexus_game_agent_events_user_time
  on nexus_private.nexus_game_agent_events(user_id, created_at desc);
alter table nexus_private.nexus_game_agent_events enable row level security;
revoke all on nexus_private.nexus_game_agent_events from public, anon, authenticated;
grant all on nexus_private.nexus_game_agent_events to service_role;

create or replace function nexus_private.nexus_claim_due_game_agent_tasks(p_limit integer default 5)
returns setof public.nexus_game_agent_tasks
language plpgsql
security definer
set search_path to ''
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
       and not exists (
         select 1 from public.nexus_game_runtime_controls c
          where c.paused = true and c.scope in ('global', t.game_slug)
       )
       and not exists (
         select 1 from public.nexus_game_user_controls c
          where c.user_id = t.user_id
            and c.paused = true
            and c.game_slug in ('*', t.game_slug)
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
