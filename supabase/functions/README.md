# Supabase Edge Function Source and Operations Snapshot

Initial source-recovery snapshot: 2026-12-02  
Live inventory refreshed: 2026-12-03 05:23 UTC  
Supabase project ref: `wqhtyceefghgubfagcym`

The repository currently contains 20 recovered Edge Function entrypoints plus two isolated source candidates (`nexus-paper-trading-runner` and `nexus-game-discovery`) under:

`supabase/functions/<function-slug>/index.ts`

The two isolated candidates are source-only until they are reviewed and deliberately deployed. The new game-discovery candidate uses authenticated public Google News RSS searches; it does not create game accounts, play games or submit wallet transactions.

The versions, active state, JWT verification settings and Supabase-reported bundle hashes observed during the 2026-12-03 05:06 UTC inventory are recorded in `SNAPSHOT_MANIFEST.md`.

## Important safety notes

- This is a source and operational snapshot, not an instruction to deploy every function.
- Function secrets are not included. Keep API keys, service-role keys, JWTs and provider credentials in Supabase secrets/Vault only.
- The generated TypeScript definitions describe the public schema at retrieval time; they are not a SQL schema dump and do not replace migrations.
- The two rows currently recorded in the remote `supabase_migrations.schema_migrations` ledger have been recovered byte-for-byte into `supabase/migrations/`; SHA-256 checksums are pinned in `supabase/migrations/manifest.json` and verified by CI. This is not a full database schema dump.
- The snapshot does not include a complete database schema dump, Vault secret values, project Auth settings or Cloudflare deployment configuration. The two migrations currently recorded in the remote Supabase history are separately recovered under `supabase/migrations/`.
- Compare each source snapshot with the live deployed version before making changes.
- Imported dependencies are referenced by URL/package specifiers in the source. A pinned Wrangler development dependency is present in `package.json`; a complete dependency lockfile and broader reproducible-build review remain follow-up work.

## Validation and current operational state

- The repository contains 21 Edge Function `index.ts` entrypoints. Backend CI runs Deno tests and type-checks all 21 source entrypoints.
- The initial 2026-12-02 source-recovery pattern scan found no matches for several high-confidence credential formats. This scan is not a complete secret scanner and does not prove every possible credential format is absent.
- On 2026-12-03 05:06 UTC, `nexus-worker-runner` was active as Edge Function version 15 with JWT verification enabled.
- The worker uses OpenRouter's dynamic `openrouter/free` route followed by one explicit `:free` fallback. It disables reasoning-only output, parses response text safely, redacts provider diagnostics and handles HTTP 429 using bounded `Retry-After` backoff. No paid Gemini/provider fallback exists.
- Three fixed official RSS/Atom feeds are used as a public-source fallback: Ethereum Foundation, U.S. SEC and Federal Reserve Board. Feed/item URLs are restricted to exact allowlisted HTTPS hosts; no CAPTCHA or anti-bot challenge is bypassed.
- Research automation schedules are documented in `docs/NEXUS_RESEARCH_AUTOMATION.md`. The worker runner checks the task queue every five minutes; a guarded task seeder schedules one rotating public-research task every six hours.
- Model discovery remains metadata-only. Discovered GitHub/Hugging Face records are not installed, enabled or security-approved. At the snapshot time, 50 candidates (25 GitHub, 25 Hugging Face) retained `security_status='pending'`.
- No production database migration was applied as part of the 2026-12-03 worker improvements. The exact SQL of the two remote migration-history entries is now source-recovered and checksum-verified in `supabase/migrations/`. Other historical DDL outside those two ledger rows may still require a separate schema-only reconciliation.
- Server-side paper trading remains inactive: no paper accounts, no enabled server bots and no paper-runner cron job were present at the snapshot time.

## Follow-up work

1. Recover a full schema-only database dump and reconcile DDL changes that are not represented by the two remote migration-history rows.
2. Complete model license, provenance and security review before enabling or installing any model.
3. Review outstanding Supabase Auth/RLS security and performance advisories before changing policies.
4. Add deeper unit/integration coverage for agent orchestration and worker task lifecycle.
5. Keep production deployment approval-gated; never enable wallet signing, withdrawals or real-money trading through the research pipeline.
