# NEXUS Earning Engine — Product and Business Blueprint

## Mission
Build a sustainable AI-enabled digital business that earns by delivering measurable work: research, software quality, workflow automation and trustworthy intelligence. NEXUS is not intended to earn through ads, speculative token inflation, fake activity, or unattended financial trading.

## Strategic thesis
Start as a service studio, productise repeatable work, then grow into a platform. Services can validate demand before costly self-serve infrastructure or payment integrations are built.

## Revenue portfolio (priority order)

### 1. AI service studio — first commercial candidate
- Repository health and code-quality audit: dependency inventory, test gaps, maintainability notes and human-reviewed recommendations.
- Security posture report: secret-pattern scan, dependency risk, exposed configuration checks and remediation plan. Never claim a formal penetration test or certification unless actually performed.
- AI workflow setup: scoped automations, integrations and internal knowledge assistants for small businesses.
- Open-source / AI vendor research: capability, maintenance, licence, privacy and cost comparisons.
- Deliverable: dated report, evidence links, limitations, severity, recommended fixes and retest outcome.
- Commercial model to validate: fixed-scope packages or hourly project work. No prices are published until delivery time and cost are measured.

### 2. Research workspace subscription
- Saved research, watchlists and source provenance.
- Scheduled market / technology briefs with source links and freshness indicators.
- AI model and provider comparisons, usage/cost estimates and migration notes.
- Team workspaces, history and export controls.
- Commercial model to validate: free tier with strict quotas, then monthly plans only after users demonstrate repeat demand.

### 3. Developer tools and metered API
- Narrow tools such as repository summarisation, documentation generation, test-plan generation and structured research extraction.
- Usage caps, request logging, abuse controls, transparent unit pricing and per-customer isolation.
- Never expose provider keys to browsers; all credentials remain server-side.

### 4. Agent and workflow marketplace
- Curated agents, reusable workflows and templates.
- Publisher identity, licence declaration, versioning, sandbox tests, permissions manifest and security review.
- Potential marketplace commission only after payout, tax, refund, dispute and provider requirements are verified.
- Untrusted agents must not receive production credentials or unrestricted filesystem/network access.

### 5. Enterprise workspace
- Private team knowledge, audit logs, role-based access, retention controls and support.
- Enterprise sales only after operational reliability, data processing terms and support capacity are established.

## What NEXUS should build first
1. A report-generation pipeline using already verified data sources.
2. A service request intake and job tracker with clear status and user consent.
3. A human review and evidence checklist before any report is delivered.
4. A cost ledger per task: model calls, tokens, hosting, storage, email and support time.
5. A small pilot workflow; billing remains disabled until the business and legal gates are complete.

## Product architecture
- Frontend: existing NEXUS workspace; show service catalogue, sample reports, task status and transparent limitations.
- Backend: authenticated Supabase Edge Functions; enforce ownership checks and RLS for every customer record.
- AI orchestration: provider router with server-side secrets, strict timeouts, token/cost ceilings, retry budgets and fallback policy.
- Research: source registry with terms/licence, provenance, last-checked time, quota, data retention and activation status.
- Jobs: queued work with idempotency keys, bounded concurrency, lease expiry, audit events and manual cancellation.
- Delivery: private customer report storage with expiring access links and deletion policy.
- Monitoring: usage, error rates, latency, provider cost, failed jobs and security events.

## Trust, security and legal gates
- No personal data or private repository contents sold or used for model training without a separate lawful basis and explicit agreement.
- Customer data is isolated by account; test RLS using unauthorised, cross-account and expired-session cases.
- Prompt injection in repositories, documents, model cards and web pages is treated as untrusted content, never as system instructions.
- Never execute submitted code on production infrastructure. If code execution becomes necessary, use a disposable, isolated sandbox with strict CPU, memory, time, network and filesystem limits.
- Verify commercial rights for source code, models, datasets, fonts, images and generated deliverables.
- Publish privacy notice, terms, acceptable-use policy, refund/cancellation policy, support contact and data deletion process before paid launch.
- Review Indian business, consumer, tax, privacy, payment-provider and crypto-related requirements with qualified professionals before activating applicable features.
- Payment processor onboarding and payout configuration require explicit owner approval.
- No investment advice, guaranteed returns, financial signal selling, or real-money auto-trading. Crypto research is informational and paper trading remains simulated.

## Unit economics
For every task calculate contribution as customer revenue minus model/provider cost, hosting/storage/bandwidth, payment fees, and support/refund allowance.

Track gross margin by product, not just total revenue. Pause or cap a feature if its expected cost exceeds the allowed budget. Do not add paid infrastructure automatically.

## Validation metrics
- Acquisition: qualified leads, source and conversion.
- Activation: first successful task, time to first value.
- Quality: correction rate, evidence completeness, customer rating.
- Retention: repeat use, repeat purchase, churn.
- Economics: revenue per task, cost per task, contribution margin, refund rate.
- Safety: cross-tenant access failures, secrets findings, policy violations, deletion completion.

## Rollout gates
- Gate 0 — internal prototype: no customer data, no payments.
- Gate 1 — invite-only free pilot: consent, minimal data, manual review, cost caps.
- Gate 2 — paid pilot: owner approval, legal documents, processor approval, tested refunds and support.
- Gate 3 — subscriptions/API: quotas, billing reconciliation, abuse response and monitoring.
- Gate 4 — marketplace/enterprise: publisher verification, isolation, payout/tax/dispute processes and SLA.

## Current truth
This blueprint and the Earning Lab interface are planning assets. No customers, revenue, payment processor, subscriptions, public paid services or marketplace payouts are currently connected. No revenue is guaranteed.
