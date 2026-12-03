# NEXUS Self-Improvement Pipeline

**Status reviewed:** 2026-12-03  
**Current implementation:** Scheduled read-only research, gated AI code proposals (including tightly scoped `index.html` UI/UX proposals), scheduled model discovery, and verified Cloudflare production deployment. PR #49 remains an unmerged Draft.  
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

The proposal agent is restricted to a small allow-list of audit, test, documentation files and `index.html`. It rejects unapproved paths, file creation/deletion/renames, mode changes, patches above 80 KB and changes above 450 lines. A separate validation job checks any proposed patch in an isolated container without provider secrets or network access. Only after validation can the workflow create at most one open draft PR. The agent may return a justified no-change result; this is preferred to inventing an unsupported change.

The workflow cannot self-approve, merge, change secrets, alter production data, or deploy. A provider response of `NEXUS_NO_CHANGE` is a valid outcome; the model is not required to invent a change every run. The repository setting **Allow GitHub Actions to create and approve pull requests** was enabled by the owner on 2026-12-03. The publishing path has not yet been exercised after that change because the latest model run returned no proposal; therefore successful automated PR publication is not yet verified.

**Latest evidence (2026-12-03):**

- Manual run [#20](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47029930572): model generation and independent network-isolated validation passed. The publisher was blocked by GitHub's repository setting that prevents `GITHUB_TOKEN` from creating pull requests. The candidate proposed an unjustified HIGH-to-MEDIUM risk downgrade, so it was not accepted.
- Manual run [#21](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47031335893): generation succeeded, but independent validation rejected an inaccurate unified-diff hunk count before the isolated test job. The generator used `git apply --recount`, while independent validation and publishing did not. No candidate was accepted or published from that run.
- PR #30 aligned the generator, independent validator and publisher on `git apply --recount`, added a regression test for inaccurate hunk counts, and added a protected workflow invariant test. It was merged as `4b6f3be28455e439ddfb3be9263d0aecc42917a9`. Self-Improvement CI, Research audit, Frontend validation and the Cloudflare Preview build all passed.
- Manual run [#22](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47032263739) completed successfully and the model returned `No justified low-risk code proposal`. Validation and publishing were correctly skipped because no patch was proposed. This is a valid outcome; the agent must not invent changes.
- PR #49 extends the allow-list to `index.html`, adds HTML validation to the isolated proposal validator, and makes the audit mark recovered-but-unattested migration history as `partial`/HIGH rather than complete.
- Manual run [#39](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47054027682) on PR #49's exact head `8aea61d8aaf33d07635da0972004c5488223fb42` completed successfully. The model declined to propose a UI change because no safe, evidence-backed improvement was found; isolated validation and PR publishing were skipped. No files or branches were changed by that run.

The repository-wide Actions PR-creation permission is owner-enabled. Keep the workflow's job permissions scoped to `contents: write` and `pull-requests: write`, and verify the publisher only when a safe proposal reaches that stage.

### 3. Scheduled Supabase model discovery

The deployed Edge Function `nexus-model-discovery` is configured to be invoked by the active Supabase Cron job:

- Job name: `nexus-model-discovery-every-six-hours`
- Job ID: `18`
- UTC schedule: `17 0,6,12,18 * * *`
- India schedule: 05:47, 11:47, 17:47 and 23:47
- Authentication: existing Supabase Vault references; no credential is stored in Git.
- Sources: Hugging Face and GitHub public metadata APIs.

**Verification on 2026-12-03:** a test invocation returned HTTP 200 and persisted 50 records: 25 Hugging Face and 25 GitHub entries. All entries are labelled `discovered` and `security_status=pending`.

This process only inventories candidates. It does not install, activate, execute or grant privileges to discovered models. Licenses, maintenance, security and runtime suitability still require review. The Cron job is confirmed active. A read-only query of `cron.job_run_details` observed a successful scheduled execution at 2026-12-03 06:17 UTC (`status=succeeded`, `return_message=1 row`). The earlier 50-row dataset came from the separate one-time HTTP 200 verification call.

The schedule's source SQL is tracked at `supabase/changes/schedule_nexus_model_discovery_every_six_hours.sql`. It references Vault secret names only; it contains no secret values.

### 4. Cloudflare deployment and verification

The repository now tracks `wrangler.jsonc` and `.assetsignore`. The Preview configuration includes the required `previews` block and exposes only the application entry page as a static asset.

Production was most recently deployed and verified for merge commit `abe02d37b85f01d5a127bdcd351e0e2a587f9df9`:

- Cloudflare build: `42b7b8a4-5139-4040-bd5a-f99cdb7f04dc`
- Status: Ready / successful; active production Worker
- Version/build identifier: `42b7b8a4`
- Build timestamp: 2026-12-03 03:53:34 UTC
- Production URL: https://project-nexus-ai.risus8154.workers.dev/

PR #30 changes only CI/workflow handling and tests, not the application runtime or static assets, so its successful Cloudflare Preview check did not require a new production Worker deployment. The production Worker remains on the verified `abe02d37` build.

A read-only smoke test confirmed the homepage rendered, core dashboard sections were visible, and `/supabase-client.js`, `/supabase/`, `.github/` and `/wrangler.jsonc` were not publicly accessible.

## What is still not autonomous or complete

- The proposal agent only creates reviewable draft PRs after independent validation. It cannot self-merge or self-deploy.
- It has not yet demonstrated a consistent stream of useful, correctly validated proposals. No-change is a valid safe outcome.
- The self-improvement research workflow is a repository audit, not a full live infrastructure/security audit.
- Model discovery stores candidate metadata only; no candidate model is trusted or installed automatically.
- The repository contains two recovered, already-applied migration files, but the manifest explicitly records `history_complete: false`. The audit therefore reports migration history as `partial` and raises a HIGH-severity finding. Reconciliation with the current production schema is still needed before schema automation; do not infer or generate missing migrations from this recovered subset.
- The `nexus-paper-trading-runner` Edge Function is deployed and marked ACTIVE (version 1), but no `nexus-paper-trading-every-minute` Cron job exists, and no bot schedule has been activated. No live trading is involved; the separate activation SQL remains gated pending a safe cost/quota and operational review.
- Branch-protection and required-review settings have not been independently verified.
- Email API acceptance is not proof of inbox delivery.

## Latest implementation and live checks (2026-12-03)

### Proposal-agent reliability
- Manual proposal run [#40](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47054840427) returned a justified no-change result because the prompt's short HTML excerpt did not contain the complete overview table body and renderer.
- The proposal context builder now supplies bounded, exact source windows around the overview table, market table, relevant renderers, refresh function and empty-state CSS instead of taking only the first 12 KB of `index.html`. A regression test verifies that these source fragments are included within the 36 KB context budget.
- Manual proposal run [#41](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47055189956) reached OpenRouter but failed with HTTP 429 because the free-model daily quota was exhausted. The code now classifies that specific free-model rate-limit response as a safe no-change outcome; it does not switch to a paid model or purchase credits. The updated quota-handling branch is covered by tests. A manual end-to-end retry after this fix has not yet been verified.
- Manual read-only Research run [#151](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47055143917) passed on the latest proposal-context commit.
- On commit `0884899907d9092123825939d5a38cc55c9622f6`, Self-Improvement CI, Frontend Validation and Research all passed. The baseline CI includes the new source-context and provider-quota regression tests.

### Live Supabase read-only reconciliation
- The linked production migration ledger was queried read-only and returned exactly two custom migration versions: `20261202235757` (`nexus_server_paper_trading_foundation`) and `20261202235909` (`nexus_paper_rpc_invoker_security`). Both version/name pairs match the recovered SQL files and manifest.
- A separate read-only catalog inventory returned 66 public base tables (all 66 have RLS enabled), 5 public views, 12 public functions and 81 public RLS policies. The two recovered migrations do not reconstruct this broader schema, so the full migration history remains **PARTIAL / HIGH**. No schema dump has been captured and no `migration repair`, reset, `db push`, DDL or SQL write was performed.
- Supabase security advisors report two exposed `SECURITY DEFINER` functions callable by anon/authenticated (`public.handle_new_user()`, which is attached to a user trigger, and `public.rls_auto_enable()`, an event-trigger function), disabled leaked-password protection, and 36 RLS initialization-plan performance warnings.
- These findings require a reviewed security change. No function grants, authentication settings, RLS policies or production database objects were changed. Do not blindly revoke privileges or alter policies without verifying trigger/event-trigger behavior and the intended access model.
- The active `nexus-model-discovery-every-six-hours` Cron job (job ID 18) is scheduled for `17 0,6,12,18 * * *`; the latest observed scheduled run succeeded. The `nexus-paper-trading-every-minute` job is absent. The `nexus-paper-trading-runner` Edge Function is deployed ACTIVE (version 1), but is not scheduled.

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

The repository-level GitHub Actions setting that permits workflows to create and approve pull requests was enabled by the owner on 2026-12-03. The publisher still needs an end-to-end verification with a safe proposal. The latest manual run #39 returned no proposal, so no publish attempt occurred. Do not treat a generated patch or branch as an opened or reviewed PR.

## Approval boundaries

Production database migrations, RLS/authentication changes, service-secret changes, provider billing, wallet/signing/transaction changes, paper-trading activation and irreversible operations remain gated. Never run SQL generated by a model directly against production.

## Rollback

- Code: revert the reviewed merge commit.
- Model discovery schedule: unschedule only `nexus-model-discovery-every-six-hours`; the SQL source file includes the rollback command.
- Cloudflare: use a verified prior production version only after confirming the affected deployment.
- Do not roll back or disable unrelated market-ingestion or airdrop schedules.
