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
- The owner confirmed that the website is hosted on Cloudflare Pages and that website edits are made through the GitHub repository's `index.html`.
- The self-improvement foundation PR adds CI, a change-report workflow, policy and templates. Its CI checks are baseline checks only, not full browser, integration, database migration, or deployment tests. Run #17 passed the baseline checks and report gate; Resend accepted the email report.
- The Cloudflare monitoring dashboard draft PR now includes a mocked-DOM runtime test harness. GitHub Actions run #4 passed static frontend validation and all five runtime cases. This is not a live browser test.
- A green baseline CI run is not proof that the complete website or Supabase backend is healthy.

## Recovery priorities

### P0 — Preserve production and recover source of truth
1. Keep main unchanged while inventory is incomplete.
2. Export the current deployed website source and compare it with main/index.html.
3. Export deployed Supabase Edge Function source, especially nexus-ai-engine, nexus-airdrop-discovery, and nexus-email-reporter.
4. Export actual applied SQL schema/migrations and identify which migrations are already applied.
5. Verify the Cloudflare Pages project's connected repository, production branch, build command, output directory, and latest deployment status. Hosting provider is confirmed as Cloudflare Pages; the exact Pages project configuration still needs verification.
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

## Email workflow configuration and verification

The owner has confirmed that the GitHub Actions repository settings are now configured:
- Actions secret: `RESEND_API_KEY` (value is intentionally not recorded here)
- Actions variable: `NEXUS_REPORT_TO = risus8154@gmail.com`
- Actions variable: `NEXUS_REPORT_FROM = onboarding@resend.dev`

GitHub Actions run #17 passed the baseline checks and PR-report gate. The email job completed and Resend accepted the report (message ID `01a236f2-c244-728b-928d-cf0b6d1d0454`). This confirms provider acceptance, not final inbox delivery. Never place secret values in commits or pull-request text.

## Current readiness decision

NOT READY for autonomous production self-modification or deployment.

Safe capabilities can be enabled incrementally: repository research, code proposals, isolated branches, PR creation, baseline CI, and email notifications. Production SQL, auth, wallet, secrets, and deployment remain approval-gated until end-to-end safeguards are implemented and tested.

## Next required evidence

- Current deployed `nexus-ai-engine` source and all related Edge Functions.
- Current SQL schema/migrations or a Supabase schema export.
- Cloudflare Pages project configuration: connected repository, production branch, build command, output directory, and latest deployment status.
- Confirmation whether the deployed website matches `main/index.html`.

## Current automated test evidence (2026-12-02)

- NEXUS Self-Improvement CI run #17: baseline repository checks PASSED; complete PR change-report gate PASSED; Resend API accepted the change report.
- NEXUS Frontend Validation run #4 for the Cloudflare dashboard PR: static HTML/JavaScript validation PASSED; runtime tests PASSED for authenticated success, HTTP/auth error, malformed JSON, network rejection, and missing authentication helper.
- These are CI/static and mocked-DOM tests. A real signed-in browser test, live Cloudflare connector test from the page, full Supabase integration test, and Pages deployment verification remain outstanding.

Never paste secret values into chat or GitHub files. Use the provider's secret manager.
