do $$
declare
  job_row record;
begin
  select jobname, schedule, command
    into job_row
    from cron.job
   where jobname = 'nexus-game-eligibility-research-daily';

  if not found then
    raise exception 'Daily official game research Cron job was not scheduled.';
  end if;
  if job_row.schedule <> '17 2 * * *' then
    raise exception 'Unexpected official game research Cron schedule: %', job_row.schedule;
  end if;
  if position('nexus-game-strategy' in job_row.command) = 0
     or position('research_candidates' in job_row.command) = 0 then
    raise exception 'Daily job does not call the read-only research_candidates action.';
  end if;
end;
$$;
