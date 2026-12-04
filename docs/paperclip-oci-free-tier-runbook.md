# Paperclip on Oracle Cloud Always Free — conditional deployment runbook

Status: prepared, not provisioned. This is a deployment candidate, not a live service.

## Why OCI is the current candidate

Oracle documents an Always Free Ampere A1 allowance equivalent to up to 2 OCPUs and 12 GB RAM per tenancy per month, plus 200 GB of Always Free block volume. This is materially more capable than the free sleeping services previously evaluated and is sufficient to attempt a small isolated Paperclip pilot.

Official sources:
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://www.oracle.com/in/cloud/free/
- https://www.oracle.com/in/cloud/free/faq/

Important limitations:
- Always Free compute must be provisioned in the tenancy's home region; capacity is not guaranteed and "out of host capacity" can block creation.
- Oracle may reclaim idle Always Free instances. Its documented idle rule uses a 7-day period where 95th percentile CPU and network utilization are each below 20%, and memory below 20% for A1. Do not generate artificial load to evade this policy.
- Signup requires an accepted credit/debit card for identity verification and may place a temporary authorization hold. Oracle says it is removed by the bank and is not an actual charge, but this is still a user billing instrument and cannot be supplied or accepted by an agent.
- Always Free does not include an SLA or Oracle Support service requests.
- The free quota is capped; any usage beyond the Always Free limits can incur charges. Do not create paid resources or upgrade the tenancy.

## Proposed pilot shape

- Image: Ubuntu ARM64, Always Free eligible.
- Shape: VM.Standard.A1.Flex, start at 1 OCPU / 6 GB RAM; increase only within documented 2 OCPU / 12 GB Always Free quota.
- Boot volume: 50 GB (inside the Always Free block-volume allowance).
- Paperclip: pin release `v2026.1202.0`; use its official Docker quickstart Compose file.
- Persistent Paperclip data: bind-mounted host directory on the boot volume; verify backups before any real work.
- Network: authenticated + private deployment; prefer Tailscale/private access for the first isolated pilot. Do not expose the unauthenticated `local_trusted` mode publicly.
- Firewall: do not open port 3100 to the public internet. Permit only the selected private overlay/reverse proxy path.
- Secrets: generate independent `BETTER_AUTH_SECRET` and `PAPERCLIP_TOOL_ACTION_SIGNING_SECRET` on the host. Never commit them, paste them into chat, or print them in logs.
- Agent model provider: no provider key is included. A running Paperclip web UI without a configured provider is not proof that agents can execute. Provider costs/quotas must be separately verified before enabling agents. Do not reuse NEXUS's embedding-only secret as a general agent key.

## Required setup gates

1. User-owned OCI Free Tier tenancy exists and user has confirmed the home region and that the Console marks the selected shape, boot volume, and network resources Always Free.
2. Capacity is available for the A1 shape in the home region.
3. Cost guardrails are reviewed; no paid shape, paid disk, paid egress, or Pay-As-You-Go upgrade is selected.
4. ARM64 image build and Paperclip startup pass on the exact pinned release.
5. Authenticated/private login works; public unauthenticated access is impossible.
6. Durable data survives a controlled container restart and VM reboot.
7. Backup and restore are tested.
8. A private connectivity path from NEXUS's server-side adapter to Paperclip is designed and verified. Tailscale access from an operator device alone does NOT automatically make Paperclip reachable from a Cloudflare Worker.
9. Supabase user-to-Paperclip company mapping and two-user isolation tests pass before exposing any NEXUS UI actions.
10. At least one test agent completes a synthetic task; stop/pause, failure handling, budget caps, audit logs, and approval gates are verified.

## Install outline (execute only after all account/cost gates)

Use the upstream release's own Docker Compose quickstart, not an unpinned `master` checkout:

```bash
git clone --branch v2026.1202.0 --depth 1 https://github.com/paperclipai/paperclip.git
cd paperclip
mkdir -p data/docker-paperclip
chmod 700 data data/docker-paperclip
```

Generate the two independent secrets locally on the VM and store them in a root-readable environment file with mode 0600. Do not use the same value for both secrets. Keep the upstream quickstart in authenticated mode and private exposure. Set `PAPERCLIP_PUBLIC_URL` to the final private hostname before first login; do not expose the raw port publicly.

Then follow the pinned release's `docs/deploy/docker.md` and `docker/docker-compose.quickstart.yml` exactly. Confirm the release still supports ARM64 before building. Do not add a public reverse proxy until its TLS, authentication, and access policy have been reviewed.

## NEXUS integration boundary

The Paperclip server is separate from the Cloudflare Worker. The browser must never receive Paperclip credentials. NEXUS integration requires a server-side adapter and a secure, authenticated network path. Cloudflare Worker-to-private-Tailscale connectivity is not assumed. If no no-cost secure path is available, keep the NEXUS integration read-only/disconnected and do not claim a live connection.

Initial pilot data must be synthetic. No wallet, trading, withdrawal, payment, account-linking, production deployment, or external messaging tools are enabled.

## Current result

- OCI is a viable *candidate* based on published Always Free capacity, but it has not been provisioned or capacity-tested.
- The user's OCI account/card verification and region/capacity are not accessible to this repository workflow.
- No VM, storage, network, DNS, Tailscale, provider key, or Paperclip server has been created.
- No live Paperclip connection or agent execution is claimed.
- Deployment remains blocked until account ownership, no-charge resource labels, host availability, and secure NEXUS connectivity are verified.
