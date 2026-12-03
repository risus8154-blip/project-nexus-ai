# NEXUS Research Automation — Live Operations

Last verified: 2026-12-03 05:23 UTC  
Project: `wqhtyceefghgubfagcym`

## Scheduled jobs

| Job ID | Job | Schedule (UTC) | India time | Purpose |
|---:|---|---|---|---|
| 18 | `nexus-model-discovery-every-six-hours` | `17 0,6,12,18 * * *` | 05:47, 11:47, 17:47, 23:47 | Discover GitHub/Hugging Face metadata only |
| 19 | `nexus-worker-runner-every-five-minutes` | `*/5 * * * *` | Every 5 minutes | Process up to 2 approved public-research tasks |
| 20 | `nexus-ai-task-seeder-every-six-hours` | `27 0,6,12,18 * * *` | 05:57, 11:57, 17:57, 23:57 | Queue one rotating public-research task |

All three jobs were verified active in `cron.job`. Job 19's latest observed run at 05:05:00 UTC succeeded. Jobs 18 and 20 were active but had no run record yet at the 05:06 UTC snapshot because their next scheduled times were later.

## Task seeder behavior

The task seeder rotates through three already-mapped active research workers:

1. Alpha Report Analyst — public-source Bitcoin/Ethereum catalysts and risk research.
2. Funding Intelligence — zero-upfront-cost crypto grants and developer bounties.
3. Project Researcher — official zero-cost testnets and airdrop research.

It creates a task only when:
- The NEXUS Core and Research Boss mapping are active/available.
- The worker is active and has all four required permissions with `requires_approval=false`.
- No task was created for the user during the previous five hours.
- No task is currently pending or in progress.

It creates one task per six-hour cycle, not an unlimited queue. Task prompts prohibit fees, wallet connections/signatures, KYC bypass, trade instructions and guaranteed-reward claims.

## Worker runtime and provider safety

- `nexus-worker-runner` was active as Supabase Edge Function version 15 with `verify_jwt=true` at 05:06 UTC.
- It uses OpenRouter's dynamic `openrouter/free` route first and one explicit `:free` fallback (`baidu/ernie-5.5-flash-preview:free`). Both routes are free-tier routes; there is no Gemini or paid-provider fallback.
- The chat request includes `reasoning: { enabled: false }`. Response parsing accepts text and text-block outputs; reasoning-only/empty completions are reported using metadata only.
- Provider HTTP 429 becomes a typed rate-limit error. The runner respects `Retry-After`, defaults to 15 minutes if absent, applies a minimum 15-second delay and caps the delay at six hours. It does not try another model after a 429 within the same task attempt.
- Provider diagnostics redact configured API keys, bearer tokens and common secret/token/password fields; remove control characters and are capped at 240 characters.
- Evidence collection logs only safe metrics (duration, query count, source count, feed success/warnings and sanitized source-provider labels). Raw research text and credentials are not placed in that diagnostic log.
- Free inference is best-effort and subject to provider rate limits; it has no production availability guarantee.

## Official RSS/Atom source fallback

The worker fetches only three fixed HTTPS sources with bounded timeouts and exact host allowlists:
- Ethereum Foundation blog: `blog.ethereum.org`
- U.S. SEC press releases: `www.sec.gov`
- Federal Reserve Board press releases: `www.federalreserve.gov`

Each feed is independently validated. Item links must use HTTPS and the same exact approved host. Redirects outside the allowlist, credentialed URLs, non-HTTPS links and unapproved external hosts are rejected. The worker does not bypass CAPTCHA or anti-bot challenges.

Live verification completed successfully on 2026-12-03:
- 3 of 3 official feeds returned parseable items.
- 18 evidence items were collected (up to 6 per feed).
- Two recent research tasks completed using the OpenRouter free ERNIE route.
- Search-provider anti-bot challenges were recorded as warnings; no bypass was attempted.
- The generated summaries explicitly state that RSS snippets are not full article verification and distinguish source publication dates from task execution dates.

## Model discovery boundaries

The model discovery function runs every six hours and had 50 candidates at the snapshot time (25 GitHub, 25 Hugging Face). These records are metadata-only. All candidates retain `security_status='pending'`; none is installed, enabled or treated as security-approved.

## Current execution snapshot

At 05:14 UTC:
- Three workers were active and 22 inactive.
- Task status counts were 17 completed, 2 failed, 0 pending or in progress.
- The two failed tasks in this development window were model/provider verification attempts that exhausted retries before the later successful free-model run.
- The completed research checks confirmed 3/3 official feeds and 18 source items.

## Supabase security and performance follow-ups

The read-only Supabase linter snapshot at 2026-12-03 05:14 UTC reported:

- Two `SECURITY DEFINER` functions in the public schema have execute privileges inherited by `PUBLIC`, `anon` and `authenticated`: `public.handle_new_user()` and `public.rls_auto_enable()`.
- The definitions are trigger-only routines with no arguments: `handle_new_user()` is attached to the `auth.users` AFTER INSERT trigger `on_auth_user_created`; `rls_auto_enable()` is attached to the `ensure_rls` DDL event trigger for CREATE TABLE commands in the public schema. They are not ordinary application RPC routines. The linter warning still deserves a permission review.
- Supabase Auth leaked-password protection is disabled.
- 36 RLS policies have an `auth_rls_initplan` performance warning because auth/current-setting calls may be evaluated per row. The general optimization pattern is `(select auth.uid())` or `(select current_setting(...))`, but each policy must be reviewed for behavior before editing.

No function grants, Auth settings or RLS policies were changed during this work. Permission revocation, leaked-password protection and RLS rewrites require a separate security review, staging validation and explicit approval before production changes.


## Supabase migration-history recovery

The two applied rows in `supabase_migrations.schema_migrations` have now been recovered to `supabase/migrations/` using the exact recorded SQL statement strings:

- `20261202235757_nexus_server_paper_trading_foundation.sql`
- `20261202235909_nexus_paper_rpc_invoker_security.sql`

Their SHA-256 values are pinned in `supabase/migrations/manifest.json` and verified by `node scripts/verify-supabase-migration-snapshot.mjs` in CI. The recovery is source-only; no SQL was run against the live database. The two remote records contain no rollback statements. This is the exact two-row remote migration ledger, not a full schema dump or proof that every historical DDL change is represented.

## What this does not activate

- No real-money trading, exchange order placement, wallet signing or withdrawals.
- No server-side paper-trading accounts or enabled bots. There were 0 paper accounts, 0 enabled server bots and 0 paper-runner cron jobs at the snapshot time.
- No production database migration, Auth/RLS change or model installation.
- Only the three mapped research workers are eligible; the remaining worker/agent rows are not automatically activated.

## Verification queries

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname in (
  'nexus-model-discovery-every-six-hours',
  'nexus-worker-runner-every-five-minutes',
  'nexus-ai-task-seeder-every-six-hours'
)
order by jobid;
```

```sql
select status, count(*)
from public.nexus_ai_tasks
group by status
order by status;
```

Never query or print `vault.decrypted_secrets` values in diagnostics or reports.
