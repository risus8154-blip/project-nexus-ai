# NEXUS Self-Evolving AI System (SEAS)

## Purpose
Build a guarded, continuously improving development system for NEXUS AI. SEAS may propose and implement low-risk changes in an isolated Git branch, run automated checks, and open a pull request. Production changes must not be applied directly from an AI-generated patch.

## Repository baseline (2026-12-01)
- Repository: `risus8154-blip/project-nexus-ai`
- Default branch: `main`
- Visibility: private
- Current root files: `README.md`, `index.html`, `supabase-client.js`
- The frontend calls the Supabase Edge Function `nexus-ai-engine`.
- The Edge Function source is not present in this repository tree and must be added or managed separately before SEAS can safely modify backend logic.
- `supabase-client.js` is a large generated/bundled file; do not auto-edit or regenerate it without identifying its source and build process.

## Target architecture
1. **Code inventory** — identify source files, generated assets, runtime entry points, secrets boundaries, and deployment paths.
2. **Issue intake** — collect user-approved feature requests, runtime errors, test failures, and maintenance opportunities.
3. **Planner** — produce a small, scoped change plan with affected files, risk level, and acceptance criteria.
4. **Developer agent** — create changes only on a dedicated short-lived branch; never push AI changes directly to `main`.
5. **Validation** — run syntax, lint, unit, integration, dependency, and secret-leak checks that are available for the repository.
6. **Review gate** — automatically open a pull request with a summary, diff, test evidence, and rollback notes.
7. **Deployment gate** — only merge/deploy after required checks pass. High-risk changes require explicit owner approval.
8. **Learning log** — record task, commit, test outcomes, failures, and rollback events without storing credentials or private user data.
9. **Scheduler** — run a bounded daily maintenance cycle; skip safely when the AI provider is unavailable or rate-limited.

## Autonomy policy
- May automate: documentation, isolated UI improvements, low-risk refactors, test additions, formatting, and fixes covered by tests.
- Must require owner approval: authentication, authorization/RLS, database schema or migrations, secrets, billing/provider configuration, wallet code, trading execution, production deployment, and changes that broaden data access.
- Must stop on failed tests, uncertain scope, missing secrets, provider rate limits, or inability to restore the previous version.
- Never execute arbitrary shell commands supplied by a model. Use a fixed allowlist of build/test commands and isolated runners.
- Never expose Supabase service-role keys, GitHub tokens, OpenRouter keys, or user session tokens to the browser or model prompt.

## Implementation phases
- Phase 0: inventory and safe Git workflow (current).
- Phase 1: add automated checks and pull-request-only change workflow.
- Phase 2: add error/task intake and development memory.
- Phase 3: add constrained coding agent and sandbox validation.
- Phase 4: add scheduled daily maintenance and approval-gated deployment.

## Immediate prerequisites
- Locate and version-control the deployed Supabase Edge Function source for `nexus-ai-engine` (without committing secrets).
- Identify how `supabase-client.js` is generated, or explicitly mark it as a protected generated artifact.
- Add a minimal test/build configuration for the existing single-file frontend before enabling automated code edits.
