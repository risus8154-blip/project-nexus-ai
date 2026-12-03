-- DRAFT ONLY: NEXUS private, user-owned game strategy reports.
-- Review and test on an isolated PostgreSQL 17 database before production use.
begin;

create table if not exists public.nexus_game_strategy_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_slug text not null check (game_slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  game_name text not null check (length(game_name) between 1 and 120),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array'),
  knowledge jsonb not null check (jsonb_typeof(knowledge) = 'object'),
  strategy_report jsonb not null check (jsonb_typeof(strategy_report) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, game_slug)
);

create index if not exists idx_nexus_game_strategy_reports_owner_updated
  on public.nexus_game_strategy_reports(user_id, updated_at desc);

alter table public.nexus_game_strategy_reports enable row level security;
revoke all on public.nexus_game_strategy_reports from anon, authenticated;
grant all on public.nexus_game_strategy_reports to service_role;

commit;

-- No authenticated table policies are intentional: the Edge Function verifies
-- the Supabase user JWT, derives user_id from auth.getUser(), and scopes every
-- read to that verified user. Browser clients cannot query this table directly.
-- Rollback: drop table public.nexus_game_strategy_reports;
