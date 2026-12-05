-- Refresh official Terms, gameplay API and configured reward evidence daily.
-- This job only researches registry entries that are active, currently permitted,
-- and explicitly allow the gameplay action. It never creates accounts or plays games.
select cron.schedule(
  'nexus-game-eligibility-research-daily',
  '17 2 * * *',
  $job$
    select net.http_post(
      url := 'https://wqhtyceefghgubfagcym.supabase.co/functions/v1/nexus-game-strategy',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (
          select decrypted_secret from vault.decrypted_secrets
          where name = 'nexus_ingest_secret' limit 1
        )
      ),
      body := '{"action":"research_all","trigger":"scheduled"}'::jsonb,
      timeout_milliseconds := 45000
    );
  $job$
);
