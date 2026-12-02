# NEXUS Repository Audit and Recovery Plan

Audit date: 2026-12-02
Repository: risus8154-blip/project-nexus-ai
Default branch inspected: main

## Executive summary

The repository is connected and readable. The current default branch contains the website entry point, but it is not yet a complete, reproducible source of truth for the deployed NEXUS system. Do not enable autonomous production edits or deployment until the source inventory and deployment mapping are verified.

## Verified observations

- index.html exists (about 99 KB) and contains the NEXUS website.
- index.html contains an inline reference to the nexus_auth_session storage key.
- supabase-client.js exists (about 1.3 MB), but begins with a saved ChatGPT webpage (DOCTYPE HTML and ChatGPT page metadata), not JavaScript source. Treat this file as contaminated/misnamed. Do not load it as JavaScript, overwrite it with guessed code, or delete it until references and the known-good deployed source are recovered.
- The inspected main tree does not contain supabase/functions/, supabase/migrations/, or package.json.
- A separate seas-foundation branch contains planning/audit documents, but it is not the default branch.
- The self-improvement foundation PR adds CI, a change-report workflow, policy and templates. Its CI checks are baseline checks only, not full browser, integration, database migration, or deployment tests.
- A green baseline CI run is not proof that the complete website or Supabase backend is healthy.

## Recovery priorities

### P0 — Preserve production and recover source of truth
1. Keep main unchanged while inventory is incomplete.
2. Export the current deployed website source and compare it with main/index.html.
3. Export deployed Supabase Edge Function source, especially nexus-ai-engine, nexus-airdrop-discovery, and nexus-email-reporter.
4. Export actual applied SQL schema/migrations and identify which migrations are already applied.
5. Identify the hosting provider and its connected repository, branch, build command, output directory, and deployment status.
6. Replace contaminated supabase-client.js only after locating the correct source and confirming whether any page references it.

### P1 — Make builds reproducible
1. Add a package manifest only after identifying actual runtime/build requirements.
2. Add deterministic lint, syntax, unit, and browser smoke tests appropriate to the real code.
3. Add a Supabase migration directory with ordered, reviewed migrations; never generate destructive production SQL from an untrusted model response.
4. Add secret scanning and dependency checks. Never commit API keys, service-role keys, JWTs, wallet private keys, or .env files.

### P2 — Controlled self-improvement
1. AI may research, draft code, create isolated branches, and open pull requests.
2. Each PR must include before/after, reason, expected effect, risk, test evidence, deployment status, and rollback steps.
3. Run tests in isolated CI/staging before merge.
4. Require explicit owner approval for production database/auth/security/wallet/payment/secrets changes and production deployment until safeguards are proven.
5. Deploy only validated changes with versioned artifacts, health checks, monitoring, and tested rollback.
6. Email the owner at meaningful stages: proposal, CI result, approval required, deployment result, and rollback.

## Email workflow configuration still required

The GitHub Actions workflow expects these repository settings:
- Actions secret: RESEND_API_KEY
- Actions variable: NEXUS_REPORT_TO = the owner's confirmed report address
- Actions variable: NEXUS_REPORT_FROM = a sender identity accepted by Resend

A Supabase Edge Function secret does not automatically become a GitHub Actions secret. Configure the GitHub secret separately in repository settings. Never place secret values in commits or pull-request text.

## Current readiness decision

NOT READY for autonomous production self-modification or deployment.

Safe capabilities can be enabled incrementally: repository research, code proposals, isolated branches, PR creation, baseline CI, and email notifications. Production SQL, auth, wallet, secrets, and deployment remain approval-gated until end-to-end safeguards are implemented and tested.

## Next required evidence

- Current deployed nexus-ai-engine source and all related Edge Functions.
- Current SQL schema/migrations or a Supabase schema export.
- Hosting provider/deployment configuration.
- Confirmation whether the deployed website matches main/index.html.

Never paste secret values into chat or GitHub files. Use the provider's secret manager.
