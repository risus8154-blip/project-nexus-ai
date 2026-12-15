# Backend contract tests awaiting main-branch API extraction

These tests are preserved from the reviewed Farming feature branch but are deliberately excluded from the frontend-only Vitest run. They require the matching NOVARA Worker endpoints and SQL migrations, which are not yet ported onto this clean main-based branch.

- `App.progression.sql-contract.test.ts` checks the server's Level 100 zero-XP sentinel and client nullish fallback.
- `CookingKitchen.test.ts` checks the signed-session Worker route and server-side recipe validation.

Do not delete or silently weaken these contracts. Move them into the active test suite only after the Worker handlers and migrations are ported, dependency-reviewed, and validated on disposable PostgreSQL 17.
