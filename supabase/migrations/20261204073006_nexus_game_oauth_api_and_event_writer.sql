
alter table nexus_private.nexus_game_oauth_transactions set schema public;
alter table nexus_private.nexus_game_oauth_tokens set schema public;
revoke all on public.nexus_game_oauth_transactions from public, anon, authenticated;
revoke all on public.nexus_game_oauth_tokens from public, anon, authenticated;
grant all on public.nexus_game_oauth_transactions to service_role;
grant all on public.nexus_game_oauth_tokens to service_role;

create or replace function public.nexus_record_game_agent_event(
  p_task_id uuid,
  p_user_id uuid,
  p_game_slug text,
  p_event_type text,
  p_progress_percent integer default null,
  p_summary text default '',
  p_details jsonb default '{}'::jsonb
) returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare
  event_id bigint;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_event_type not in ('queued','leased','progress','succeeded','retry_scheduled','paused','blocked','failed','cancelled') then
    raise exception 'unsupported game agent event type';
  end if;
  if p_progress_percent is not null and (p_progress_percent < 0 or p_progress_percent > 100) then
    raise exception 'progress must be between 0 and 100';
  end if;
  if jsonb_typeof(coalesce(p_details, '{}'::jsonb)) <> 'object'
     or octet_length(coalesce(p_details, '{}'::jsonb)::text) > 4096 then
    raise exception 'event details must be an object no larger than 4 KiB';
  end if;
  insert into nexus_private.nexus_game_agent_events
    (task_id,user_id,game_slug,event_type,progress_percent,summary,details)
  values
    (p_task_id,p_user_id,p_game_slug,p_event_type,p_progress_percent,left(coalesce(p_summary,''),500),coalesce(p_details,'{}'::jsonb))
  returning id into event_id;
  return event_id;
end;
$function$;
revoke all on function public.nexus_record_game_agent_event(uuid,uuid,text,text,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.nexus_record_game_agent_event(uuid,uuid,text,text,integer,text,jsonb) to service_role;
