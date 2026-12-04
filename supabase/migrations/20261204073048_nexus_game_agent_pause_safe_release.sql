
create or replace function nexus_private.nexus_release_game_agent_task(
  p_task_id uuid,
  p_lease_token uuid,
  p_reason text default 'Paused by safety control.',
  p_next_run_at timestamptz default null
) returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  changed_rows integer;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_task_id is null or p_lease_token is null then
    return false;
  end if;
  update public.nexus_game_agent_tasks as t
     set status = 'queued',
         attempts = greatest(t.attempts - 1, 0),
         lease_expires_at = null,
         lease_token = null,
         next_run_at = coalesce(p_next_run_at, clock_timestamp() + interval '5 minutes'),
         last_error = left(coalesce(nullif(p_reason,''),'Paused by safety control.'),1000),
         updated_at = clock_timestamp()
   where t.id = p_task_id
     and t.status = 'leased'
     and t.lease_token = p_lease_token;
  get diagnostics changed_rows = row_count;
  return changed_rows = 1;
end;
$function$;
revoke all on function nexus_private.nexus_release_game_agent_task(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function nexus_private.nexus_release_game_agent_task(uuid,uuid,text,timestamptz) to service_role;

create or replace function public.nexus_release_game_agent_task(
  p_task_id uuid,
  p_lease_token uuid,
  p_reason text default 'Paused by safety control.',
  p_next_run_at timestamptz default null
) returns boolean
language sql
set search_path to ''
as $function$
  select nexus_private.nexus_release_game_agent_task(p_task_id,p_lease_token,p_reason,p_next_run_at);
$function$;
revoke all on function public.nexus_release_game_agent_task(uuid,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.nexus_release_game_agent_task(uuid,uuid,text,timestamptz) to service_role;
