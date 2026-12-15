# NOVARA Farming main-branch extraction

## Scope of this commit

This branch is a clean integration branch created directly from `main`. It contains the Farming frontend and its licensed assets copied as Git blobs from the reviewed Farming feature branch. It does not inherit that branch's commit history or unrelated changes.

## Included

- React 19 + TypeScript + Vite application under `apps/farming/`.
- Phaser 3 game scene, original NOVARA pixel assets, LDtk map, navigation, sound, farming UI modules and their source-level tests.
- The standalone app package manifest and browser-smoke script.

## Deliberately not wired or activated yet

- The current `main` Worker does not contain the `/api/farming/*` handlers used by this client. Do not add a Farming launch link or deploy this app until the backend API is separately ported and tested.
- No Farming SQL migrations, daily reward schedule, land prices, token issuance, or Worker changes are included in this frontend-only extraction.
- No Staging/Production database operation, deploy, Mining/wallet change, or PR merge is performed here.

## Required next phases

1. Port the Worker handlers and shared wallet adjustment with an explicit diff against current `main`; preserve existing Mining routes and response semantics.
2. Build a dependency-ordered backend migration set against the canonical schema snapshot; validate on disposable PostgreSQL 17 and review every existing object dependency.
3. Add a launch route only after backend and auth checks pass.
4. Run unit, policy/security, clean-install SQL, Worker integration, and desktop/mobile browser smoke tests on this branch.
5. Keep the 453-day Level 1-to-10 XP target (11,322 XP at the 25 XP/day cap), fixed seed prices, NOVARA-only currency, retired Ludo, no fingerprinting, and fail-closed 45-day land economy gates.

This branch is intentionally not release-ready. It is a clean source extraction checkpoint, not a deployment artifact.


## Frontend CI finding and correction

The first clean-branch CI run exposed two backend-coupled test files that read Worker/SQL sources not present on `main`. The frontend extraction now keeps those exact backend contract tests under `apps/farming/tests/pending-backend/`, outside the frontend-only Vitest run, and retains the UI-level XP display assertions as active tests. This is an explicit test boundary, not a claim that backend contracts passed. They must be re-enabled after the Worker and SQL dependencies are integrated.


## CI follow-up

The first CI run correctly failed because two source-branch tests attempted to read Worker/SQL files absent from `main`. Those backend contract tests are now preserved in `apps/farming/tests/pending-backend/`; frontend-only tests remain active. The clean-branch workflow now runs the app's Vitest suite, TypeScript/Vite production build, desktop/mobile Playwright render, and the repository's root NOVARA tests/security/policy checks. Backend tests remain a hard release gate and are not reported as passed.
