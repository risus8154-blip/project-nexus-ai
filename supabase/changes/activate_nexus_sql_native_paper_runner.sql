-- NEXUS SQL-native paper runner activation.
-- OPT-IN ONLY. Do not run until the proposal SQL and tests are reviewed,
-- free-tier DB workload is measured, and the owner explicitly approves.
-- This job executes SQL directly; it does not invoke a Supabase Edge Function.

do $nexus$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this activation script as the postgres database role.';
  end if;

  if not exists (
    select 1
    from cron.job
    where jobname = 'nexus-sql-paper-runner-every-minute'
  ) then
    perform cron.schedule(
      'nexus-sql-paper-runner-every-minute',
      '* * * * *',
      'select nexus_paper_internal.run_paper_trading_tick();'
    );
  end if;
end;
$nexus$;

-- Verify after explicit activation:
-- select jobid, jobname, username, schedule, active
-- from cron.job
-- where jobname = 'nexus-sql-paper-runner-every-minute';
--
-- Rollback: stop the job before any database objects are removed.
-- select cron.unschedule(jobid)
-- from cron.job
-- where jobname = 'nexus-sql-paper-runner-every-minute';
