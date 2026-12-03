# Supabase Edge Function Source and Operations Snapshot

Initial source-recovery snapshot: 2026-12-02  
Live inventory refreshed: 2026-12-03  
Supabase project ref: `wqhtyceefghgubfagcym`

This repository contains 21 Supabase Edge Function entrypoints under:

`supabase/functions/<function-slug>/index.ts`

The function versions, active state, JWT verification settings and Supabase-reported bundle hashes observed on 2026-12-03 are recorded in `SNAPSHOT_MANIFEST.md`.

## Important safety notes

- This is a source and operational snapshot, not an instruction to deploy every function.
- Function secrets are not included. Keep API keys, service-role keys, JWTs and provider credentials in Supabase secrets/Vault only.
- The generated TypeScript definitions describe the public schema at retrieval time; they are not a SQL schema dump and do not replace migrations.
- The snapshot does not include database schema migrations, Vault secret values, project Auth settings or Cloudflare deployment configuration.
- Compare each source snapshot with the live deployed version before making changes.
- Imported dependencies are referenced by URL/package specifiers in the source. Reproducible dependency locking and per-function tests remain follow-up work.

## Validation and current operational state

- The repository contains 21 Edge Function `index.ts` entrypoints. Backend CI runs Deno tests and type-checks all 21 source entrypoints.
- The initial 2026-12-02 source-recovery pattern scan found no matches for several high-confidence credential formats. This scan is not a complete secret scanner and does not prove every possible credential format is absent.
- On 2026-12-03, `nexus-worker-runner` was deployed as version 7. It uses OpenRouter free routes only; the Gemini/paid-provider fallback was removed. If the free-provider key is missing, it fails before claiming a task.
- Research automation schedules are documented in `docs/NEXUS_RESEARCH_AUTOMATION.md`. The worker runner is scheduled every five minutes; a guarded task seeder schedules one public-research task every six hours across the three mapped research workers.
- Model discovery remains metadata-only. Discovered GitHub/Hugging Face records are not installed, enabled or considered security-approved. The current discovered models retain `security_status='pending'`.
- No production database migration was applied as part of this source/operations update. The migration baseline still needs schema-only recovery and a reviewed reconciliation.
- Server-side paper trading remains inactive: no paper accounts or enabled server bots were created, and no paper-runner cron job is active.

## Follow-up work

1. Recover and reconcile the schema-only database baseline before adding migration history.
2. Complete model license, provenance and security review before enabling or installing any model.
3. Review outstanding Supabase Auth/RLS security and performance advisories before changing policies.
4. Add deeper unit/integration coverage for agent orchestration and worker task lifecycle.
5. Keep production deployment approval-gated; never enable wallet signing, withdrawals or real-money trading through the research pipeline.
