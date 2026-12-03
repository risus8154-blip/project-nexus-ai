-- NEXUS model-discovery schedule.
-- Applied to the production Supabase project on 2026-12-03.
-- Runs the existing authenticated discovery Edge Function every six hours.
-- Uses Vault references only; no API key or service secret is stored in this file.
-- Each successful run upserts public Hugging Face/GitHub model metadata.
-- Discovered entries remain pending review; this does not install or activate models.

select cron.schedule(
  'nexus-model-discovery-every-six-hours',
  '17 0,6,12,18 * * *', -- 05:47, 11:47, 17:47, 23:47 Asia/Kolkata
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'nexus_project_url'
      ) || '/functions/v1/nexus-model-discovery',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'nexus_ingest_secret'
        )
      ),
      body := jsonb_build_object(
        'trigger', 'scheduled',
        'scheduled_at', now()
      ),
      timeout_milliseconds := 20000
    ) as request_id;
  $job$
);

-- Verification (read-only):
-- select jobid, jobname, schedule, active
-- from cron.job
-- where jobname = 'nexus-model-discovery-every-six-hours';

-- Rollback (only if intentionally disabling model discovery):
-- select cron.unschedule(jobid)
-- from cron.job
-- where jobname = 'nexus-model-discovery-every-six-hours';
