# NEXUS Self-Improvement Pipeline

**Status:** Phase 1 proposal — read-only scheduled research and repository-readiness reporting  
**Risk tier:** Low for this phase; no production writes or deployments

## Goal

Give NEXUS a repeatable improvement loop without allowing model-generated code to reach production unchecked:

1. Research new models, providers, frameworks and upstream maintenance signals.
2. Inspect the tracked NEXUS source and identify engineering gaps.
3. Produce a dated report with evidence, risk and proposed next steps.
4. In a later phase, let an isolated code agent prepare a draft pull request for review.
5. Run all applicable checks and security tests.
6. Require the owner to approve merge and production deployment.
7. Verify production health and retain a rollback reference.

## What this change implements

The `nexus-self-improvement-research.yml` GitHub Actions workflow runs every six hours (cron `17 */6 * * *`, UTC) and can also be started manually. It:

- runs the existing repository baseline checks;
- validates the AI-source catalogue;
- runs offline tests for the readiness-audit script;
- inventories tracked Edge Function entrypoints, SQL change scripts, migrations, workflow files and deployment manifests;
- checks whether the repository has a model-discovery schedule and an isolated code-proposal workflow;
- runs the existing public GitHub upstream metadata audit; and
- stores the Markdown report as a 30-day workflow artifact.

The workflow has `contents: read`, checks out without a persisted GitHub credential, and does not use provider credentials, access Supabase production, write repository content, create pull requests, merge code or deploy.

## What it does not implement

This phase does **not** make NEXUS autonomously edit its own source code. The existing `nexus-worker-runner` researches assigned tasks; it does not have repository write permission, a code-execution sandbox or a verified code-generation-to-PR handoff. The deployed `nexus-model-discovery` function is separate from the weekly upstream audit and must not be described as scheduled until a real scheduler and successful invocation are verified.

The readiness report is based on repository files only. It cannot prove live Supabase schema/function parity, runtime secrets, current database health, Cloudflare production commit provenance or deployment success.

## Phased implementation

### Phase 1 — read-only research (this proposal)

- Upstream metadata review every six hours.
- Repository readiness inventory.
- CI checks and offline unit tests.
- Downloadable report artifact.

### Phase 2 — isolated code proposal agent (not implemented)

Required before enabling:

- a dedicated, least-privilege GitHub App or token limited to the NEXUS repository, with contents read and pull-request creation permissions only;
- a provider/inference credential stored only in a protected server-side secret store, with explicit free-tier/quota checks;
- a disposable sandbox with no production database, deployment credentials, wallet keys or unrestricted network access;
- a strict allow-list of files the agent may propose changing;
- patch-size, time, dependency and output limits;
- mandatory offline tests, static analysis, secret scanning and a human-readable before/after report;
- creation of a **draft** pull request only; and
- no ability for the agent to approve, merge, change permissions, alter secrets or deploy.

No such scoped credential or code-agent runner is assumed to exist in the current GitHub Actions environment. Do not reuse a Supabase service-role key as a GitHub token.

### Phase 3 — review and release controls (not implemented)

- Add required owner review and branch protection after verifying the repository's current settings.
- Require green checks and staging evidence before merge.
- Treat database, authentication, RLS, wallet, payment, secrets, billing and deployment changes as high risk.
- Merge only after explicit owner approval.

### Phase 4 — deployment verification and rollback (not implemented)

- Verify Cloudflare deployment SHA against the approved merge commit.
- Run post-deploy smoke checks and monitor errors.
- Record deployment and rollback identifiers.
- Automatically roll back only where the hosting platform's rollback action is verified and the change is safe to reverse; otherwise stop and alert the owner.

## Cost and safety

- Phase 1 uses GitHub Actions and public GitHub metadata only. It does not create paid services or model inference usage.
- No Supabase cron schedule, schema migration, Edge Function deployment or Cloudflare configuration is changed by this proposal.
- The workflow is intentionally read-only. It may report a gap, but it must never fix a production system by inventing or applying SQL.
- An audit result or upstream repository metadata is evidence for review, not proof of license suitability, security or production readiness.

## Acceptance criteria for Phase 1

- The audit script works without credentials or network access.
- Unit tests cover both missing and present readiness signals.
- The scheduled workflow runs repository checks, tests, upstream metadata review and stores a report artifact.
- The workflow has read-only repository permissions and no deployment steps.
- A successful Phase 1 workflow is not represented as full autonomous self-development.

## Rollback

Close the associated pull request without merging. The proposal adds only documentation, an audit script, unit tests and a read-only workflow. It creates no persistent production data or runtime resources.
