-- NEXUS one-time, per-user preference for automatic read-only game monitoring.
-- The public username is not a credential. No game password/API key is stored.
create table if not exists public.nexus_game_agent_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  game_slug text not null default 'splinterlands-readonly'
    check (game_slug = 'splinterlands-readonly'),
  public_username text not null
    check (public_username ~ '^[a-z0-9][a-z0-9.-]{2,15}$'),
  enabled boolean not null default true,
  consented_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexus_game_agent_preferences enable row level security;

drop policy if exists "Users can read own game agent preferences"
  on public.nexus_game_agent_preferences;
create policy "Users can read own game agent preferences"
  on public.nexus_game_agent_preferences for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own game agent preferences"
  on public.nexus_game_agent_preferences;
create policy "Users can create own game agent preferences"
  on public.nexus_game_agent_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id and enabled = true);

drop policy if exists "Users can update own game agent preferences"
  on public.nexus_game_agent_preferences;
create policy "Users can update own game agent preferences"
  on public.nexus_game_agent_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Keep client permissions minimal; RLS policies enforce per-user row ownership.
revoke all privileges on public.nexus_game_agent_preferences from anon, authenticated;
grant select, insert, update
  on public.nexus_game_agent_preferences to authenticated;
grant all on public.nexus_game_agent_preferences to service_role;
