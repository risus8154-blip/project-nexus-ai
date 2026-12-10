# Primary Supabase pre-NOVARA schema snapshot

- Captured: 2026-12-07 UTC
- Project: NEXUS AI / Primary
- Project ref: gpohkluapbxgwwaiauit
- Database: ACTIVE_HEALTHY, PostgreSQL 17.12
- Scope: schema metadata only; all five legacy app tables had 0 rows at audit.
- This is a reconstruction aid, not a provider-managed PITR/full physical backup.

## Legacy application objects reviewed and removed

All five tables were RLS-enabled and had zero rows:
- public.nexus_games
- public.nexus_game_research
- public.nexus_game_user_progress
- public.nexus_game_automation_controls
- public.nexus_game_activity

## RLS policies

- nexus_game_activity_select_own: SELECT to authenticated; auth.uid() = user_id.
- nexus_game_controls_select_own: SELECT to authenticated; auth.uid() = user_id.
- nexus_game_research_authenticated_read: SELECT to authenticated; USING true.
- nexus_game_progress_select_own: SELECT to authenticated; auth.uid() = user_id.
- nexus_games_public_verified_read: SELECT to anon and authenticated; automation_status <> 'blocked'.

## Constraints and indexes

- nexus_games: PK game_slug; checks for slug, game name length, status, automation status and HTTPS URL fields; unique B-tree on game_slug.
- nexus_game_research: PK id; FK game_slug to nexus_games with ON DELETE CASCADE; checks for HTTPS source URL, findings JSON object and verification status; indexes on (game_slug, checked_at DESC) and unique PK.
- nexus_game_user_progress: PK id; unique (user_id, game_slug); FKs to auth.users(id) and nexus_games(game_slug) with ON DELETE CASCADE; checks for account status and JSON-object progress/reward_summary; indexes on PK and unique user/game.
- nexus_game_automation_controls: PK (user_id, game_slug); FKs to auth.users(id) and nexus_games(game_slug) with ON DELETE CASCADE; check requiring user_approved_at when gameplay is enabled.
- nexus_game_activity: PK id; FKs to auth.users(id) and nexus_games(game_slug) with ON DELETE CASCADE; checks for activity type and JSON-object details; indexes on PK and (user_id, created_at DESC).

## Columns

- nexus_games: game_slug text, game_name text, publisher text default '', official_website_url text null, official_terms_url text null, official_api_docs_url text null, game_status text default 'unverified', automation_status text default 'research_only', permitted_actions text[] default ARRAY['public_research'], evidence_checked_at timestamptz null, evidence_expires_at timestamptz null, notes text default '', created_at timestamptz default now(), updated_at timestamptz default now().
- nexus_game_research: id bigint identity, game_slug text, source_url text, source_type text default 'official', title text default '', summary text default '', findings jsonb default '{}', verification_status text default 'unverified', checked_at timestamptz default now(), expires_at timestamptz null, created_at timestamptz default now().
- nexus_game_user_progress: id uuid default gen_random_uuid(), user_id uuid, game_slug text, account_status text default 'not_connected', progress jsonb default '{}', reward_summary jsonb default '{}', last_checked_at timestamptz null, created_at timestamptz default now(), updated_at timestamptz default now().
- nexus_game_automation_controls: user_id uuid, game_slug text, research_enabled boolean default true, gameplay_enabled boolean default false, user_approved_at timestamptz null, pause_reason text default '', updated_at timestamptz default now().
- nexus_game_activity: id bigint identity, user_id uuid, game_slug text, activity_type text, status text default 'recorded', details jsonb default '{}', created_at timestamptz default now().

## Objects deliberately retained

Supabase-managed schemas (auth, storage, realtime, vault, graphql, graphql_public, extensions, pgbouncer) and provider extensions were not modified. No Auth users, storage objects, secrets, or Supabase-managed objects were deleted.

## Restore note

The legacy tables had no rows. Table definitions, checks, constraints, indexes and RLS policy rules above are recorded for reconstruction. This file is not a full physical backup or PITR restore point. NOVARA core schema is maintained separately in supabase/changes/novara_core_schema_preview.sql.
