# Recovered migration history archive

Files in this directory preserve original SQL recovered from earlier Git history when the Staging migration ledger records an applied migration whose source is missing from the current `supabase/changes/` set.

**Do not execute these files as a batch or apply them to an existing database.** They are provenance evidence only. Some objects have since been changed by later migrations, and the verified clean-install process uses the schema-only snapshot in `supabase/bootstrap/novara_staging_schema.sql` plus the guarded runtime seed.

Before any future replay or migration-history repair:
1. Compare the archived source with the deployed catalog.
2. Check later forward migrations and current function bodies.
3. Create a separately reviewed forward-only migration if a real schema change is required.
4. Test only on a disposable PostgreSQL 17 database first.

Never modify a live Staging or Production database merely to make its migration history appear complete.
