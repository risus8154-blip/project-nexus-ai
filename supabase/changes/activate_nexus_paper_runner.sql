-- NEXUS paper runner schedule activation.
-- DO NOT RUN on the current Free plan unless always-on availability, quotas and
-- cost have been explicitly reviewed. Apply only after the SQL foundation and
-- Edge Function are deployed and tested.

do $nexus$
begin
  if not exists (
    select 1 from cron.job where jobname = 'nexus-paper-trading-every-minute'
  ) then
    perform cron.schedule(
      'nexus-paper-trading-every-minute',
      '* * * * *',
      $command$
        select net.http_post(
          url := (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'nexus_project_url'
            limit 1
          ) || '/functions/v1/nexus-paper-trading-runner',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', (
              select decrypted_secret
              from vault.decrypted_secrets
              where name = 'nexus_ingest_secret'
              limit 1
            ),
            'x-nexus-runner-secret', (
              select decrypted_secret
              from vault.decrypted_secrets
              where name = 'nexus_paper_runner_secret'
              limit 1
            )
          ),
          body := '{"action":"run"}'::jsonb,
          timeout_milliseconds := 55000
        );
      $command$
    );
  end if;
end;
$nexus$;

-- Rollback (run only when intentionally disabling this scheduler):
-- select cron.unschedule(jobid)
-- from cron.job
-- where jobname = 'nexus-paper-trading-every-minute';
