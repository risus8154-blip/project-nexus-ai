-- Planned change (not applied): private mapping between one NEXUS user and one Paperclip company.
-- Keep this in supabase/changes until reviewed and applied through the Supabase migration workflow.
create table if not exists public.nexus_paperclip_company_map (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paperclip_company_id text not null unique check (length(trim(paperclip_company_id)) between 1 and 160),
  connection_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexus_paperclip_company_map enable row level security;
alter table public.nexus_paperclip_company_map force row level security;

create policy "Users can read own Paperclip connection status"
on public.nexus_paperclip_company_map
for select to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.nexus_paperclip_company_map from public, anon, authenticated;
grant select on table public.nexus_paperclip_company_map to authenticated;
grant all on table public.nexus_paperclip_company_map to service_role;

comment on table public.nexus_paperclip_company_map is
  'Server-provisioned one-to-one NEXUS user to Paperclip company mapping. Browser users can read only their own connection status; no client writes.';
