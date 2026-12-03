# NEXUS Web3 Games Center — Preview QA

Verified: 2026-12-03 (UTC)
Pull request: https://github.com/risus8154-blip/project-nexus-ai/pull/50
Preview URL: https://82556ad6-project-nexus-ai.risus8154.workers.dev
Preview deployment commit: e3deb79d72680d04af3248be00191623c9d3e00b

## Browser-rendered page verification

The Cloudflare PR preview was fetched successfully (HTTP/browser fetch completed without a page error) and its rendered page content included:
- Web3 Game Operations Center heading and safe-operations explanation.
- Local game tracker and stage filters.
- Public game discovery panel and recent-leads area.
- GameFi directory links.
- Read-only wallet status panel.
- Explicit status that no game automation connector is active.

The production URL https://project-nexus-ai.risus8154.workers.dev was also fetched successfully. Its rendered content did not include the Web3 Game Operations Center section. Therefore the feature is preview-deployed, not production-live.

## What this check does not prove

- Interactive browser actions (add/edit/delete game, filters, scan button, strategy-prompt handoff, cloud-sync button) have not been exercised end-to-end.
- Authenticated discovery calls against the hosted Supabase function have not been proven.
- Supabase cloud sync is unavailable until the proposed schema is reviewed and deployed.
- The PR preview is a Cloudflare preview deployment, not the production deployment.
- No 24×7 game-playing agent, automatic signup/login, reward claim or wallet transaction automation is active.

## Release blockers

1. Complete interactive preview QA with a signed-in test account and confirm no cross-user data leakage.
2. Reconcile the incomplete historical Supabase migration ledger before any production DDL.
3. Validate the dual-auth function and schema against a local Supabase stack or an isolated equivalent; the disposable PostgreSQL CI harness is not a full Auth/PostgREST emulator.
4. Obtain explicit release approval before merging, applying production schema/grants, replacing the active Edge Function or enabling Cron.
5. After release approval, deploy each layer separately and verify the actual production URL, function version, RLS behavior and scheduled job.

## Cost boundary

No Supabase branch was created. Routine PostgreSQL/RLS SQL checks use the disposable PostgreSQL 17 GitHub Actions service container. GitHub Actions usage beyond the repository owner's included allowance may be billed; the remaining allowance is not visible to this workflow.
