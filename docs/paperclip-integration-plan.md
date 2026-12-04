# Paperclip integration plan for NEXUS AI

Status: architecture / feasibility spike only. No Paperclip instance is connected or deployed by this change.

## Decision

Evaluate [paperclipai/paperclip](https://github.com/paperclipai/paperclip) as an optional, separately hosted agent-control plane. NEXUS remains the product shell, identity boundary, memory system, and source of truth for NEXUS-specific workflows. Paperclip would manage agent org structure, task assignment, approvals, budgets, schedules, and execution history.

Do not embed Paperclip's server or UI into the Cloudflare static-asset Worker. Paperclip is a persistent Node.js server + React UI with a database and agent runner requirements; the current NEXUS deployment is a Cloudflare Worker serving static assets with Supabase-backed services.

## Proposed topology

```
NEXUS browser
  -> NEXUS Cloudflare Worker (same-origin authenticated BFF/API routes; future work)
      -> Supabase Auth / authorization (NEXUS identity and tenant boundary)
      -> Paperclip private authenticated API (separate persistent host)
          -> approved agent adapters / runtimes
          -> persistent Paperclip database and workspace storage
```

The browser must never receive a Paperclip board API key, agent API key, provider key, or runtime bearer token. A future NEXUS backend-for-frontend route may hold a narrowly scoped Paperclip credential as a Worker secret and enforce the signed-in NEXUS user's permissions before forwarding requests. Do not implement this until Paperclip auth mode, API scopes, tenant mapping, CORS/CSRF behavior, and secret handling have been verified against the exact pinned release.

## Responsibilities

| Capability | System of record |
|---|---|
| NEXUS user identity, sessions, tenant membership | Supabase Auth |
| NEXUS long-term memory and embeddings | Supabase |
| NEXUS website and navigation | Cloudflare Worker |
| Agent org chart, task assignment, approvals, schedules, execution costs/history | Paperclip (if deployed) |
| NEXUS product policy, allowed tools, sensitive-action approval | NEXUS policy layer; Paperclip approval is additional, not a replacement |
| Audit correlation | NEXUS audit events with opaque Paperclip object IDs; never copy credentials |

## Required agent roles for a first pilot

1. Research agent — read-only research and summaries.
2. Developer agent — branch/worktree-only code changes; no direct production deploy.
3. Tester agent — run approved checks and report evidence.
4. Security reviewer — inspect diffs and configuration; cannot approve its own changes.
5. Coordinator — create and assign tasks; cannot bypass role permissions.

Start with one test company and synthetic/non-sensitive data. Do not connect real wallets, trading accounts, withdrawals, production secrets, or unrestricted personal accounts.

## Security requirements

- Paperclip must run in authenticated mode for any remote/private-network access. Never expose local-trusted / no-login mode to the internet.
- Prefer private network reachability (for example, a private tailnet/VPN) over public exposure.
- Use company-scoped, least-privilege credentials. Keep all tokens server-side in secret storage; redact them from logs and reports.
- Enforce NEXUS user-to-Paperclip-company mapping on every request. Fail closed if identity, membership, or Paperclip health cannot be verified.
- Deny cross-tenant reads/writes; test this with at least two synthetic users/companies.
- Require human approval for production deploys, account linking, permission changes, external messages, purchases, and any financial or wallet action.
- Agent workspaces must be isolated; untrusted repository content and web pages are data, never policy instructions.
- Apply outbound network restrictions, command allowlists, runtime sandboxing, timeouts, rate limits, and budget caps.
- Revoke credentials and stop queued work immediately on disconnect or authorization failure.
- Pin Paperclip to a reviewed version/commit; do not use floating `latest` in production.

## Hosting and cost gate

Paperclip's documented self-host path requires Node.js 24.11+ and pnpm 9.15+ (or Docker), a persistent process, persistent storage/database, and compatible agent runtimes. The current Cloudflare static Worker is not a suitable host for this process.

NEXUS's current preference is ₹0/free and cloud-first. Do not provision a paid service or assume a free tier can run this reliably. Before deployment, prove that a no-cost host offers:
- always-on or sufficient persistent execution (not a sleeping/request-only function),
- durable database and workspace storage,
- private authenticated networking or safe reverse-proxy access,
- sufficient CPU/RAM for the server and at least one agent runtime,
- backups, logs, and a recovery path.

An OCI Always Free A1 VM is now documented as a conditional candidate in `docs/paperclip-oci-free-tier-runbook.md`. It is not yet approved: OCI may reclaim idle Always Free compute, home-region capacity is not guaranteed, account signup requires card verification, and the NEXUS Worker-to-Paperclip private network path remains unproven. Do not provision or deploy until the user-owned tenancy, Always Free labels, cost guardrails, persistent storage, and secure network path are verified. If any gate fails, pause live deployment.

## Integration phases and acceptance gates

### Phase 0 — source and threat-model review
- Verify the upstream MIT license, pinned release, installation requirements, API authentication model, tenant scoping, and security advisories.
- Review the deployment mode and adapter trust boundaries.
- Output: reviewed version and threat model.

### Phase 1 — isolated proof of concept
- Run Paperclip separately from NEXUS using synthetic data.
- Create a coordinator and two read-only/test agents.
- Demonstrate create → assign → execute → review → approve/reject → audit.
- Confirm pause/stop, budget limits, and failure recovery.
- No production NEXUS credentials.

### Phase 2 — NEXUS adapter (only after Phase 1)
- Add server-side BFF routes; browser never talks to Paperclip with privileged credentials.
- Map Supabase user/tenant to one Paperclip company and enforce authorization on every route.
- Expose read-only agent/task/status views first.
- Add task creation only after tenant-isolation and CSRF/auth tests pass.
- Keep deployment, account-linking, and financial actions behind explicit human approval.

### Phase 3 — deployment decision
- Deploy only after the ₹0 hosting gate, security review, end-to-end tests, monitoring, backups, and rollback are verified.
- Keep the integration marked disconnected until a real authenticated health check and test task succeed.

## Current state

- Upstream repository reviewed: MIT license; current default branch is `master`.
- Upstream quickstart documents Node.js 24.11+ and pnpm 9.15+; Docker is also supported.
- Paperclip supports local-trusted and authenticated deployment modes. Remote access must use authenticated mode; local-trusted is loopback-only.
- NEXUS has no Paperclip endpoint, credentials, or persistent Paperclip host configured.
- Render Free, Koyeb Free, and the Cloudflare Worker are rejected as Paperclip hosts for the reasons documented above.
- OCI Always Free A1 is a conditional candidate only; see `docs/paperclip-oci-free-tier-runbook.md` for account, capacity, idle-reclamation, cost, and connectivity gates.
- No Paperclip deployment, live connection, agent execution, or 24×7 operation is claimed by this plan.


## Hosting feasibility spike — 2026-12-04

Official provider documentation was checked against the required persistent-server, durable-storage, and no-cost criteria:

| Candidate | Verified free-tier behavior | Result |
|---|---|---|
| Render Free Web Service | Spins down after 15 minutes idle; local filesystem is ephemeral; no persistent disks; free Postgres expires after 30 days; free services may restart | **Reject for persistent Paperclip deployment** |
| Koyeb Free Instance | 512 MB RAM, 0.1 vCPU, 2 GB SSD; no persistent volumes; scales to zero after one hour; explicitly not for production | **Reject for always-on Paperclip deployment** |
| Cloudflare Workers (current NEXUS host) | Request/connection lifecycle runtime; post-response `waitUntil` work is limited and can be interrupted; not a persistent Node.js service host | **Reject as Paperclip server host** |

Sources:
- Render free services: https://render.com/docs/free
- Koyeb free instances: https://www.koyeb.com/docs/reference/instances
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Paperclip installation/runtime requirements: https://docs.paperclip.ing/guides/getting-started/installation/

### Decision

The checked free tiers do not satisfy the NEXUS requirement for a reliable persistent Paperclip server with durable workspace storage. Per the ₹0 hosting gate, **do not deploy Paperclip to these services** and do not use uptime pings to bypass their idle limits.

This is a hosting feasibility result, not a test of Paperclip itself. A local/sandbox Paperclip run could still be performed as a separate non-production experiment if an available execution environment meets Node.js 24.11+, pnpm 9.15+, and storage requirements. No such Paperclip runtime has been started in this spike.

### Next safe step

Keep Paperclip integration disconnected. Continue with a NEXUS-native, non-executing agent-control UI/data model only if useful; do not label it Paperclip-connected or claim agents have executed. Revisit live integration only when a compliant persistent host is available at no cost or the user explicitly changes the zero-cost constraint.
