# NEXUS Project Status and Release Readiness

Audit date: 2026-12-02  
Repository: `risus8154-blip/project-nexus-ai`  
Default branch inspected: `main`  
Production deployment: **not changed by this audit**

## Before

Project work was distributed across multiple open, stacked pull requests. The existing recovery and audit notes did not provide one concise view of which features are proposed, what their current validation proves, and what remains blocked before release. Some earlier repository notes also describe an older tree snapshot and should not be treated as the current file inventory.

## After

This document records the verified repository/PR state on the audit date, separates code proposals from live production capabilities, and defines the remaining release gates. It is documentation only.

## Why

Prevent an incomplete feature branch or static CI pass from being mistaken for a complete, live, production-ready NEXUS system. Preserve the live Worker while its original source is recovered separately.

## Verified repository state

- `main` is the default branch at commit `ceafb8d7fb9c5f72a35d9dfe9e3da390ec528cda`.
- The repository is private and the linked GitHub connection has repository admin/push access.
- The current `main` tree contains `index.html`, `supabase-client.js`, `supabase/functions/`, `supabase/database.types.ts`, documentation, scripts and GitHub workflows.
- `supabase-client.js` is known to be contaminated/misnamed: its contents begin with saved ChatGPT webpage HTML, not JavaScript. Do not load it, delete it, or replace it with guessed code. Recover the actual intended source and check references first.
- The Cloudflare production Worker source and its full route/binding configuration are not present in the repository. Do not replace the live Worker with the static-only Wrangler candidate until the original Worker has been recovered and compared.
- The Supabase production project was previously audited read-only. The audit found 63 public tables with RLS enabled, 3 with no policies, 2 trigger/event-trigger SECURITY DEFINER functions with broad EXECUTE grants, 16 active cron jobs but no worker-runner/model-discovery schedule, and no recorded migration history in the queried migration ledger. These are findings for controlled remediation, not permission to make production changes.
- The live worker queue was empty at the prior audit. A recurring multi-agent worker process must not be described as continuously running until a safe scheduler is configured and an end-to-end task is observed.
- No credentials, tokens, JWTs, private keys, seed phrases or secret values belong in Git, PR descriptions, logs, or this report.

## Open pull request inventory

The following PRs were open when checked on 2026-12-02:

| PR | Scope | Base | Status / limitation |
|---|---|---|---|
| [#6](https://github.com/risus8154-blip/project-nexus-ai/pull/6) | AI source catalogue and provider adapters | main | Open, non-draft. Candidate providers remain dormant until keys, model IDs and explicit enable flags are configured. |
| [#8](https://github.com/risus8154-blip/project-nexus-ai/pull/8) | Global Intelligence workspace, earning roadmap, secret scan and Dependabot | main | Draft. Public-source discovery and plans; not proof of revenue or connected campaign feeds. |
| [#9](https://github.com/risus8154-blip/project-nexus-ai/pull/9) | Workflow SHA pinning, checkout credential hardening, SECURITY.md | #8 branch | Draft, stacked on #8. |
| [#10](https://github.com/risus8154-blip/project-nexus-ai/pull/10) | Earning Engine strategy and service roadmap | #9 branch | Draft, stacked. No payments, customer billing, or guaranteed income. |
| [#11](https://github.com/risus8154-blip/project-nexus-ai/pull/11) | Airdrop/quest and bounty directories plus defensive-security references | #10 branch | Draft, stacked. Curated discovery links and qualification guidance, not a live verified campaign feed or automated bounty scanner. |
| [#12](https://github.com/risus8154-blip/project-nexus-ai/pull/12) | Browser-local opportunity tracker and report drafting | #11 branch | Draft, stacked. Local browser storage; no cloud sync or automatic reward claims/report submission. |
| [#14](https://github.com/risus8154-blip/project-nexus-ai/pull/14) | HTTPS link validation and CSV formula-injection hardening | #12 branch | Draft, stacked. |
| [#15](https://github.com/risus8154-blip/project-nexus-ai/pull/15) | Reward type, eligibility, payout evidence and freshness fields | #14 branch | Draft, stacked. Values require human verification. |
| [#16](https://github.com/risus8154-blip/project-nexus-ai/pull/16) | Bounded CSV backup import | #15 branch | Draft, stacked. Import is browser-local and requires manual browser testing. |
| [#17](https://github.com/risus8154-blip/project-nexus-ai/pull/17) | Wrangler static-preview preflight configuration | main | Draft, separate. Latest observed head `d7d377d8a56c9532008d7e93d98850e01df0d9cd`; both NEXUS Self-Improvement CI and Cloudflare Preview Preflight completed successfully. This is not a production deployment and is not safe to merge as a Worker replacement until the original Worker source/behavior is recovered. |

PR #13 and #18 were closed without merging as superseded. Do not reopen or merge them.

### Stacked PR merge order

PRs #9–#16 intentionally build on preceding feature branches. They are not independent PRs against `main`. Review and validate the chain as a whole; if a sequential merge strategy is chosen, merge/rebase in dependency order and rerun checks after each base change. Do not merge the entire chain merely because an earlier run passed.

## What is and is not live

| Capability | Evidence-based status |
|---|---|
| Website source in GitHub | Present on `main`; live hosting/source parity still needs verification. |
| Cloudflare production Worker | Exists; original source recovery and behavior comparison remain outstanding. |
| Supabase market ingestion | Multiple Edge Functions and substantial market-data tables were present in the prior live audit. Current freshness/health must be checked before claiming every feed is live. |
| AI provider expansion | Proposed in PR #6; optional adapters are dormant until separately configured and tested. |
| Airdrop/quest/bounty discovery | PR #11 adds curated source links and a manual qualification workflow; it does not prove live, exhaustive campaign discovery. |
| Opportunity tracking | PRs #12–#16 propose local browser tracking, CSV export/import and diligence fields; not yet merged or production-deployed. |
| Autonomous worker execution | Queue runner code exists, but no recurring runner schedule was found in the prior audit. No continuous operation claim until scheduler and end-to-end evidence exist. |
| Earning / revenue | Strategy and service ideas only. No revenue is guaranteed or evidenced by the repository. |
| Paper trading | Simulated only; no real-money execution should be enabled. |

## Required remaining work before a safe release

### P0 — Preserve production and recover source of truth

1. Export the deployed Cloudflare Worker source and record its bindings, routes, compatibility date, triggers and environment configuration (without exposing secret values).
2. Compare deployed website files with `main` and verify the actual Cloudflare Pages/Workers project, production branch and deployment history.
3. Recover the intended `supabase-client.js` source and confirm all references before replacing the contaminated file.
4. Export a schema-only Supabase snapshot and reconcile tables, indexes, constraints, views, functions, triggers, grants and RLS policies. Do not apply migrations until a disposable restore passes.

### P1 — Validate feature PRs

1. Re-run CI for the current head of every proposed PR after its base branch is current.
2. Review the entire stacked PR diff for accidental secrets, unsafe HTML/URL handling, spreadsheet formula injection, untrusted external instructions, and unexpected network writes.
3. Test the opportunity tracker in a real browser: add/edit/delete, export/import, malformed CSV, oversized CSV, duplicate rows, invalid URLs and old localStorage records.
4. Verify official airdrop/bounty links and record source, eligibility, reward type, payout evidence, deadline, cost and last-checked time. Never label an unverified reward as cash income.
5. Test the AI provider router with mocked failures/timeouts and confirm it never repeats a potentially mutating tool call after ambiguous execution.

### P2 — Controlled production readiness

1. Add a staging environment separated from production data and credentials.
2. Add real browser smoke tests and authenticated Supabase integration tests.
3. Reconcile the database schema into ordered, reviewable migrations.
4. Review and test the documented RLS, SECURITY DEFINER grants and leaked-password protection changes in development before production.
5. Configure a worker schedule only after authenticating the scheduled request safely, setting concurrency/cost limits, and proving empty-queue plus synthetic-task behavior in development.
6. Establish verified deployment health checks and a tested rollback path before production deployment.

## Security and release rules

- Keep GitHub Actions permissions least-privilege. Prefer workflow dependency lockfiles or full-length verified action SHAs, and keep checkout credentials disabled unless a step demonstrably needs them. GitHub's guidance: [Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use) and [Workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles).
- Never run arbitrary model-generated SQL against production.
- Do not enable real-money trading, wallet signing, auto-claiming, automatic bounty submissions, or paid provider integrations without separate explicit approval and security review.
- Do not merge or deploy the static-only Cloudflare PR while the live Worker source and server-side behavior are unknown.
- A green CI run proves only the checks that ran. It does not prove live browser behavior, Supabase integration, current data freshness, production deployment, revenue, or eligibility for rewards.

## Test evidence at audit time

- Latest PR #17 head `d7d377d8a56c9532008d7e93d98850e01df0d9cd`: NEXUS Self-Improvement CI **success**; NEXUS Cloudflare Preview Preflight **success**.
- PR #16 head had a successful NEXUS Self-Improvement CI run recorded in its PR description, including the baseline and focused opportunity-diligence checks. A real browser interaction test was still required.
- Other historical green runs are branch/commit-specific and must not be treated as proof for later commits or as release approval.
- No production merge or deployment was performed by this audit.

## Expected effect

A single, auditable release-readiness record; clearer separation between implemented code, draft proposals and live production behavior; and a safer sequence for finishing the remaining work without replacing or disrupting the live Worker.

## Risk tier

Low. Documentation only; no runtime code, production database, secrets, Auth, wallet, payment, or deployment settings changed.

## Rollback

Close this documentation-only PR without merging. No production rollback is required.
