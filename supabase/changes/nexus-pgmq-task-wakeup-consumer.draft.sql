-- Durable wake-up events for the existing NEXUS task runner.
-- Queue messages contain only task/user references, never executable code.
create or replace function public.nexus_enqueue_worker_wakeup()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'pending'
     and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform pgmq.send('nexus_integration_jobs',
      jsonb_build_object('type','worker_wakeup','task_id',new.id,'user_id',new.user_id,'created_at',now()));
  end if;
  return new;
end;
$$;
revoke all on function public.nexus_enqueue_worker_wakeup() from public, anon, authenticated;
drop trigger if exists nexus_ai_tasks_enqueue_worker_wakeup on public.nexus_ai_tasks;
create trigger nexus_ai_tasks_enqueue_worker_wakeup
after insert or update of status on public.nexus_ai_tasks
for each row execute function public.nexus_enqueue_worker_wakeup();

create or replace function public.nexus_claim_integration_jobs(p_batch_size integer default 1)
returns table(msg_id bigint, read_ct integer, message jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce((select auth.jwt()->>'role'), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  return query
  select q.msg_id,q.read_ct,q.message
  from pgmq.read(queue_name := 'nexus_integration_jobs',vt := 90,qty := least(greatest(coalesce(p_batch_size,1),1),3)) q;
end;
$$;

create or replace function public.nexus_archive_integration_job(p_message_id bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce((select auth.jwt()->>'role'), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  return pgmq.archive('nexus_integration_jobs',p_message_id);
end;
$$;
revoke all on function public.nexus_claim_integration_jobs(integer) from public, anon, authenticated;
revoke all on function public.nexus_archive_integration_job(bigint) from public, anon, authenticated;
grant execute on function public.nexus_claim_integration_jobs(integer) to service_role;
grant execute on function public.nexus_archive_integration_job(bigint) to service_role;

-- Keep the existing 5-minute run as a fallback. The new one-minute wake-up
-- path invokes the same runner only when PGMQ contains a valid wake-up event.
select cron.schedule(
  'nexus-integration-queue-wakeup','* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='nexus_project_url' limit 1)
             || '/functions/v1/nexus-worker-runner',
      headers := jsonb_build_object('Content-Type','application/json','apikey',
        (select decrypted_secret from vault.decrypted_secrets where name='nexus_ingest_secret' limit 1)),
      body := '{"action":"wake","batch_size":3}'::jsonb,
      timeout_milliseconds := 115000
    );
  $job$
);

-- Wake the queue for one already-pending task so pre-existing work is not stranded.
insert into pgmq.q_nexus_integration_jobs(message)
select jsonb_build_object('type','worker_wakeup','task_id',t.id,'user_id',t.user_id,'created_at',now())
from public.nexus_ai_tasks t
where t.status='pending' and t.worker_id is not null
  and not exists (
    select 1 from pgmq.q_nexus_integration_jobs q
    where q.message->>'type'='worker_wakeup'
      and q.message->>'user_id'=t.user_id::text
  )
order by t.created_at
limit 1;
