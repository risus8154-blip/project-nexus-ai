# Recovered Supabase Edge Function Source Snapshot

Snapshot date: 2026-12-02
Supabase project ref: `wqhtyceefghgubfagcym`

This directory contains source files retrieved read-only from the deployed Supabase Edge Functions API. The repository also includes a generated public database type snapshot at `supabase/database.types.ts`. Each function is stored at the Supabase CLI-compatible path:

`supabase/functions/<function-slug>/index.ts`

## Important safety notes

- This is a source-recovery snapshot, not an instruction to deploy.
- No production Edge Function was changed by creating these files.
- Do not run `supabase functions deploy` from this branch without a separate reviewed release plan and explicit owner approval.
- Function secrets are not included. Keep API keys, service-role keys, JWTs, and provider credentials in Supabase secrets only.
- The generated TypeScript definitions describe the public schema at retrieval time; they are not a SQL schema dump and do not replace migrations.
- The snapshot does not include database schema migrations, Vault secrets, cron schedules, project Auth settings, or Cloudflare deployment configuration.
- Supabase's migration-history API returned no entries during the audit. Recover a schema-only dump and reconcile it before introducing migration files.
- Compare each source snapshot with the live deployed version before making changes. Supabase's reported function bundle hash and version are recorded in `SNAPSHOT_MANIFEST.md`.
- Imported dependencies are referenced by URL/package specifiers in the source. Reproducible dependency locking and per-function tests are follow-up work.

## Validation performed

- Retrieved all 20 active Edge Function source entries through the Supabase read-only function inspection API.
- Stored each returned `index.ts` at its corresponding function path.
- A source scan across all 20 retrieved functions found no matches for PEM private-key blocks, GitHub PATs, AWS access-key IDs, Resend keys, Google API keys, OpenAI/OpenRouter key patterns, JWT literals, or Slack token patterns.
- This pattern scan is not a complete secret scanner and does not prove that every possible credential format is absent. CI must run an independent secret scanner before merge.
- No function was invoked, redeployed, or modified during source recovery.

## Next steps

1. Run a comprehensive secret scan and Deno syntax/type checks in CI.
2. Add the missing schema-only database snapshot and reviewed migration baseline.
3. Add function-level tests and document required environment variable *names* (never values).
4. Verify each deployed function's JWT setting, auth mode, cron invocation, and runtime logs.
5. Keep production deployment approval-gated.
