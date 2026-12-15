# NOVARA Farming clean-main frontend CI scope

This validation branch runs:
- Farming-owned Vitest files under `apps/farming/src/**/*.test.ts` only.
- TypeScript and Vite production build.
- Playwright desktop and Pixel 7 mobile browser render checks.
- Root NOVARA unit/regression tests and worker/security/HTML policy checks.

Vitest is explicitly restricted to the app's own test files so dependency packages' internal test files are not accidentally collected.

Backend contract tests are preserved under `apps/farming/tests/pending-backend/` and excluded until the Worker handlers and SQL migrations are safely ported. A green run here is frontend + unchanged root regression evidence only; it does not certify backend, migration-chain, Staging, Production, or load readiness.

The branch remains a non-production extraction checkpoint. No Mine launch link, merge, shared database write, or deploy is included.
