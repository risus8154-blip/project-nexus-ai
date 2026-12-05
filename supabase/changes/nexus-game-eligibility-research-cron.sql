-- Refresh official Terms, gameplay API and configured reward evidence daily.
-- This job researches only pre-marked crypto/Web3 AI-autoplay candidates, including
-- candidates still awaiting formal Terms review. It never creates accounts, grants
-- gameplay permission, links OAuth, signs wallets or performs game actions.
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
      body := '{"action":"research_candidates","trigger":"scheduled"}'::jsonb,
      timeout_milliseconds := 45000
    );
  $job$
);
