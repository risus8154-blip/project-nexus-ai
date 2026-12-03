# NEXUS Self-Improvement Pipeline

**Status reviewed:** 2026-12-03  
**Current implementation:** Scheduled read-only research, gated AI code proposals, scheduled model discovery, and verified Cloudflare production deployment.  
**Risk boundary:** Model-generated code remains untrusted. No workflow can approve, merge, or deploy its own proposal.

## Current verified state

### 1. Scheduled repository research

The GitHub Actions workflow `.github/workflows/nexus-self-improvement-research.yml` runs every six hours at 05:17, 11:17, 17:17 and 23:17 Asia/Kolkata (UTC cron `47 23,5,11,17 * * *`). It:

- runs baseline repository and safety checks;
- validates the AI source catalogue;
- runs offline unit tests for audit and proposal-safety code;
- inventories tracked Edge Functions, SQL change scripts, migrations, workflows and deployment configuration;
- audits public GitHub upstream repository metadata; and
- uploads a dated Markdown readiness report as a 30-day workflow artifact.

The workflow uses read-only repository permissions and does not access production Supabase, write code, merge changes or deploy.

### 2. Gated AI code-proposal workflow

The workflow `.github/workflows/nexus-self-improvement-agent.yml` is enabled on the same six-hour schedule and supports manual dispatch. It checks for the GitHub Actions secret `NEXUS_CODEGEN_API_KEY` at run time and uses the OpenRouter free-model route only when the secret is present.

The proposal agent is restricted to a small allow-list of audit, test and documentation files. It rejects unapproved paths, file creation/deletion/renames, mode changes, patches above 80 KB and changes above 450 lines. A separate validation job checks the patch in an isolated container without provider secrets or network access. Only after validation can the workflow create at most one open draft PR, subject to the repository Actions permission described below.

The workflow cannot self-approve, merge, change secrets, alter production data, or deploy. A provider response of `NEXUS_NO_CHANGE` is a valid outcome; the model is not required to invent a change every run. The repository currently blocks `GITHUB_TOKEN` from creating pull requests, so the publishing job cannot finish until the owner explicitly authorizes a suitable least-privilege publishing configuration.

**Latest evidence (2026-12-03):** the parser/preamble fix is merged in commit `4f943b66`. In manual workflow run [#20](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47029930572), model generation succeeded and the independent network-isolated validation job passed. The publishing job then failed because GitHub rejected `createPullRequest` with `GitHub Actions is not permitted to create or approve pull requests`. The generated candidate branch `nexus/ai-proposal-47029930572-1` proposed changing the missing migration-history finding from HIGH to MEDIUM. That semantic downgrade was rejected during review; no draft PR was created, merged or deployed. The branch remains unmerged and is not an accepted change.

### 3. Scheduled Supabase model discovery

The deployed Edge Function `nexus-model-discovery` is now invoked by the active Supabase Cron job:

- Job name: `nexus-model-discovery-every-six-hours`
- Job ID: `18`
- UTC schedule: `17 0,6,12,18 * * *`
- India schedule: 05:47, 11:47, 17:47 and 23:47
- Authentication: existing Supabase Vault references; no credential is stored in Git.
- Sources: Hugging Face and GitHub public metadata APIs.

**Verification on 2026-12-03:** a test invocation returned HTTP 200 and persisted 50 records: 25 Hugging Face and 25 GitHub entries. All entries are labelled `discovered` and `security_status=pending`.

This process only inventories candidates. It does not install, activate, execute or grant privileges to discovered models. Licenses, maintenance, security and runtime suitability still require review.

The schedule's source SQL is tracked at `supabase/changes/schedule_nexus_model_discovery_every_six_hours.sql`. It references Vault secret names only; it contains no secret values.

### 4. Cloudflare deployment and verification

The repository now tracks `wrangler.jsonc` and `.assetsignore`. The Preview configuration includes the required `previews` block and exposes only the application entry page as a static asset.

Production was deployed and verified for merge commit `7a62b2c1d537a5fbde09c28942dc45f7d20b7efc`:

- Cloudflare build: `44182be3-9322-4917-9cd2-6b572fceca91`
- Status: Ready / successful
- Version hash shown by Cloudflare: `44182be3`
- Production URL: https://project-nexus-ai.risus8154.workers.dev/

The subsequent parser-fix merge commit `4f943b66e935e5e3e37b34cbc2f40a4c06cfa0a1` also passed the Cloudflare Workers Build check. Build `c2d906e0-3f12-4966-9d94-19c339c89050` completed successfully after `npx wrangler deploy` with no errors; the build details page did not separately expose a Worker version hash, so no new hash is claimed.

A read-only smoke test confirmed the homepage rendered, core dashboard sections were visible, and `/supabase-client.js`, `/supabase/`, `.github/` and `/wrangler.jsonc` were not publicly accessible.

## What is still not autonomous or complete

- The proposal agent only creates reviewable draft PRs after independent validation. It cannot self-merge or self-deploy.
- It has not yet demonstrated a consistent stream of useful, correctly validated proposals. No-change is a valid safe outcome.
- The self-improvement research workflow is a repository audit, not a full live infrastructure/security audit.
- Model discovery stores candidate metadata only; no candidate model is trusted or installed automatically.
- The production database currently records two migrations, while the repository's SQL history is primarily under `supabase/changes` and does not yet provide a complete, reproducible `supabase/migrations` directory. Reconciliation is still needed before schema automation.
- The server-side paper-trading runner is not active. No paper account, enabled bot or `nexus-paper-trading-every-minute` schedule is active. The separate activation SQL remains gated pending a safe cost/quota and operational review.
- Branch-protection and required-review settings have not been independently verified.
- Email API acceptance is not proof of inbox delivery.

## Required change lifecycle

1. Inspect the exact source, deployed version and current checks.
2. Research current official upstream documentation, licensing, maintenance and security.
3. Create an isolated branch and make the smallest justified change.
4. Test the patch independently with no provider secret or network access.
5. Publish a draft PR containing Before, After, Why, Expected Effect, Risk, Tests, Deployment Status and Rollback.
6. Require owner approval before merge or high-impact changes.
7. Deploy only after all required checks pass.
8. Verify the actual Cloudflare build, active commit, live smoke test and rollback reference.

## Publishing permission blocker

The repository-level GitHub Actions setting that permits workflows to create and approve pull requests is currently blocking the `GITHUB_TOKEN` publish step. This permission has **not** been enabled automatically because it changes repository-wide workflow capabilities. Until the owner explicitly reviews and authorizes a least-privilege solution, proposal generation and isolated validation can succeed while draft-PR publishing remains blocked. Do not treat a pushed candidate branch as an opened or reviewed PR.

## Approval boundaries

Production database migrations, RLS/authentication changes, service-secret changes, provider billing, wallet/signing/transaction changes, paper-trading activation and irreversible operations remain gated. Never run SQL generated by a model directly against production.

## Rollback

- Code: revert the reviewed merge commit.
- Model discovery schedule: unschedule only `nexus-model-discovery-every-six-hours`; the SQL source file includes the rollback command.
- Cloudflare: use a verified prior production version only after confirming the affected deployment.
- Do not roll back or disable unrelated market-ingestion or airdrop schedules.
