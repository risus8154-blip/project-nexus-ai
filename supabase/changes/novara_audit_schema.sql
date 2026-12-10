-- NOVARA audit database schema
-- Deploy only to the dedicated RISUS1 Supabase project.
begin;

create table if not exists public.novara_security_events (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint check (telegram_user_id is null or telegram_user_id > 0),
  event_code text not null check (event_code = any (array['device_bound','biometric_type_rejected','device_binding_rejected','daily_limit_reached','turnstile_verification_rejected','telegram_account_bound','telegram_account_binding_rejected']::text[])),
  severity text not null check (severity = any (array['info','low','medium','high','critical']::text[])),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 4096),
  created_at timestamptz not null default now()
);
alter table public.novara_security_events
  drop constraint if exists novara_security_events_event_code_check;
alter table public.novara_security_events
  add constraint novara_security_events_event_code_check
  check (event_code = any (array['device_bound','biometric_type_rejected','device_binding_rejected','daily_limit_reached','turnstile_verification_rejected','telegram_account_bound','telegram_account_binding_rejected']::text[]));
create index if not exists novara_security_events_user_time_idx on public.novara_security_events (telegram_user_id, created_at desc);
create index if not exists novara_security_events_severity_time_idx on public.novara_security_events (severity, created_at desc);

create table if not exists public.novara_ai_findings (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null check (length(agent_id) between 1 and 80),
  finding_code text not null check (length(finding_code) between 1 and 100),
  severity text not null check (severity = any (array['info','low','medium','high','critical']::text[])),
  title text not null check (length(title) between 1 and 240),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object' and pg_column_size(evidence) <= 16384),
  status text not null default 'open' check (status = any (array['open','accepted','rejected','fixed']::text[])),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists novara_ai_findings_status_time_idx on public.novara_ai_findings (status, created_at desc);
create index if not exists novara_ai_findings_severity_time_idx on public.novara_ai_findings (severity, created_at desc);

alter table public.novara_security_events enable row level security;
alter table public.novara_ai_findings enable row level security;
revoke all on table public.novara_security_events from public, anon, authenticated;
revoke all on table public.novara_ai_findings from public, anon, authenticated;
grant insert, select on table public.novara_security_events to service_role;
grant insert, select on table public.novara_ai_findings to service_role;

commit;
