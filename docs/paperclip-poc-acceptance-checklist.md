# Paperclip NEXUS proof-of-concept acceptance checklist

This checklist is intentionally fail-closed. A checked box requires recorded test evidence.

## Upstream and runtime
- [ ] Pin an exact Paperclip release/commit and verify its MIT license and release notes.
- [ ] Confirm Node.js/pnpm or Docker prerequisites on the chosen host.
- [ ] Prove a ₹0 host supports persistent process, durable storage, private networking, and sufficient compute.
- [ ] If any hosting requirement needs payment or sleeps in a way that breaks agents, stop and do not deploy.

## Isolated agent workflow
- [ ] Start Paperclip in authenticated mode for any remote/private access.
- [ ] Create one synthetic company and coordinator.
- [ ] Create Research and Tester agents with least privilege.
- [ ] Assign a synthetic task and verify the complete task lifecycle.
- [ ] Verify pause, stop, retry, failed-task reporting, and budget enforcement.
- [ ] Verify a reviewer cannot approve its own sensitive change.

## NEXUS identity and tenant isolation
- [ ] Map signed-in Supabase user to exactly one authorized Paperclip company.
- [ ] Verify User A cannot read or mutate User B's company, agents, tasks, or artifacts.
- [ ] Verify expired/revoked credentials fail closed.
- [ ] Ensure privileged Paperclip credentials never appear in browser code, HTML, local storage, logs, or client-visible errors.
- [ ] Verify CSRF/origin protections and server-side authorization for every mutating route.

## Operational safety
- [ ] No real wallets, withdrawals, real-money trading, or production account credentials.
- [ ] Production deploy, account linking, permission changes, and external side effects require human approval.
- [ ] Audit events include actor, tenant, action, timestamp, outcome, and opaque object IDs; no secrets.
- [ ] Verify backups, restore procedure, health monitoring, and rollback.
- [ ] Run browser and API tests before enabling any NEXUS UI controls.

## Current result
Not run. This repository change documents the architecture and gates only; it does not deploy Paperclip or mark it connected.
