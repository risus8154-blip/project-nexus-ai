# NEXUS ↔ Paperclip read-only bridge

Status: implementation scaffold; disconnected by default. No Paperclip host, API key, company mapping, or agent runtime is provisioned by this change.

## What this adds

- A server-side Supabase Edge Function, `nexus-paperclip-bridge`, that accepts signed-in Supabase users only.
- A private one-to-one table mapping each NEXUS user to one Paperclip company. Authenticated users can read only their own mapping; browser clients cannot insert or change mappings.
- A strict read-only status action. It calls Paperclip health, company, agents, and issues GET routes only.
- Server-side token handling. The browser never receives the Paperclip board token.
- A narrow response allowlist; adapter environment values, API keys, issue descriptions, and arbitrary upstream JSON are not returned.
- Fail-closed behavior when the mapping is absent/disabled, the bridge feature flag is off, the URL/token is invalid, or the upstream company identity does not match.

## Server configuration (only after a real Paperclip host exists)

Set these Supabase Edge Function secrets on the server side only:

- `PAPERCLIP_ENABLED=true` — explicit feature gate; default is off.
- `PAPERCLIP_BASE_URL=https://<private-or-authenticated-paperclip-host>` — HTTPS origin only, no path/query/userinfo.
- `PAPERCLIP_BOARD_API_KEY=pcp_board_...` — Paperclip board API token, stored as a Supabase secret, never in browser code.

The board token is a powerful credential. Enable this only for a single isolated pilot company after reviewing the Paperclip membership and token permissions. Do not configure it while the instance is in local-trusted/no-login mode. Remote access must use Paperclip authenticated mode. Prefer private network connectivity; a public HTTPS URL alone is not sufficient evidence of safe exposure.

Provision the mapping row through a trusted server-side/admin process only, with `connection_enabled=false` until the company membership, two-user isolation, and endpoint checks pass. The company ID comes from the server-side mapping, never from request JSON.

## Supported API reads

- `GET /api/health`
- `GET /api/companies/{companyId}`
- `GET /api/companies/{companyId}/agents`
- `GET /api/companies/{companyId}/issues?limit=20`

No create/update/delete, run trigger, approvals, secret management, deploy, messaging, finance, or wallet route is exposed. Paperclip API authentication and company scoping are documented at https://docs.paperclip.ing/reference/api/overview/ and https://docs.paperclip.ing/reference/api/authentication/.

## Deployment and acceptance

1. Apply the dedicated mapping-table migration.
2. Deploy the Edge Function with JWT verification enabled.
3. Confirm it returns `disconnected` with no secrets configured.
4. When a compliant Paperclip host exists, configure server-side secrets and a single synthetic test-company mapping.
5. Verify User A cannot read User B's mapping/company; verify disabled/expired credentials fail closed.
6. Verify the response contains only the documented allowlisted fields.
7. Keep all task creation and agent execution disabled until the isolated Paperclip workflow and approval model pass the existing POC checklist.

This bridge is not a Paperclip deployment and does not make NEXUS agents run on Paperclip. The free-host gate remains in force.
