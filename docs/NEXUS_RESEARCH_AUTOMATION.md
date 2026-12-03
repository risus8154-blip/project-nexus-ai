# NEXUS Research Automation — Live Operations

Last verified: 2026-12-03  
Project: `wqhtyceefghgubfagcym`

## Scheduled jobs

| Job ID | Job | Schedule (UTC) | India time | Purpose |
|---:|---|---|---|---|
| 18 | `nexus-model-discovery-every-six-hours` | `17 0,6,12,18 * * *` | 05:47, 11:47, 17:47, 23:47 | Discover GitHub/Hugging Face metadata only |
| 19 | `nexus-worker-runner-every-five-minutes` | `*/5 * * * *` | Every 5 minutes | Process up to 2 approved public-research tasks |
| 20 | `nexus-ai-task-seeder-every-six-hours` | `27 0,6,12,18 * * *` | 05:57, 11:57, 17:57, 23:57 | Queue one rotating public-research task |

All three jobs were verified active in `cron.job`. Job 19 completed its first scheduled invocation successfully. The runner smoke test returned HTTP 200 with no tasks claimed before the initial test task was enqueued.

## Task seeder behavior

The task seeder rotates through three already-mapped active research workers:

1. Alpha Report Analyst — public-source Bitcoin/Ethereum catalysts and risk research.
2. Funding Intelligence — zero-upfront-cost crypto grants and developer bounties.
3. Project Researcher — official zero-cost testnets and airdrop campaign research.

It creates a task only when:
- The NEXUS Core and Research Boss mapping are active/available.
- The worker is active and has all four required permissions with `requires_approval=false`.
- No task was created for the user during the previous five hours.
- No task is currently pending or in progress.

It creates one task per six-hour cycle, not an unlimited queue. Tasks are public web research only. Task prompts explicitly prohibit fees, wallet connections/signatures, KYC bypass, trade instructions and guaranteed-reward claims.

## AI provider safety

- The worker tries OpenRouter's dynamic `openrouter/free` router first, then one explicit `:free` fallback.
- A provider HTTP 429 stops further model attempts for that task. The runner respects `Retry-After` when available, defaults to a 15-minute backoff, and caps the delay at six hours. This avoids spending additional free-tier requests during a rate-limit window.
- OpenRouter documents that `openrouter/free` selects an available free model dynamically. Free model variants are rate-limited; failed attempts can count against daily usage. These constraints mean free inference is best-effort, not a production SLA.

- `nexus-worker-runner` is deployed as Edge Function version 7 with JWT verification enabled.
- It uses `openrouter/free` and explicitly free model IDs only.
- The Gemini fallback has been removed. If the OpenRouter free-provider key is not configured, the function returns an error before claiming a task.
- Provider error diagnostics redact configured API keys, bearer tokens and common secret/token/password fields, remove control characters and are capped at 240 characters.
- The cron job reads only the Vault secret names `nexus_project_url` and `nexus_ingest_secret`. No secret values are stored in this document.

## Model discovery boundaries

The model discovery function runs every six hours and currently records 50 candidates from GitHub and Hugging Face. Discovery is not vetting, installation, permission to execute model code or an endorsement. All candidates remain `security_status='pending'`; no model is auto-installed or enabled.

## What this does not activate

- No real-money trading, exchange order placement, wallet signing or withdrawals.
- No server-side paper-trading bots. There are still zero paper accounts and zero enabled paper bots.
- No database schema migration, Auth/RLS change or model installation.
- Only the three mapped research workers are eligible. The remaining worker and agent rows are not automatically activated.

## Verification queries

Use read-only queries such as:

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
