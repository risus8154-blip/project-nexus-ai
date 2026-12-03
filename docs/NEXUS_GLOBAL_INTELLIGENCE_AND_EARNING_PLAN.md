# NEXUS Global Intelligence & Earning Plan

## Goal
Build a free-first research and developer-intelligence product around the existing NEXUS AI market terminal. This document distinguishes working capabilities from candidates and commercial ideas.

## Working in this change
- Website page for read-only GitHub repository, pull-request and public security-advisory discovery.
- No GitHub token is required for public metadata.
- The page never accepts arbitrary URLs, sends credentials, clones repositories or executes third-party code.
- Earning Lab explains possible service lines but does not claim revenue, customers or active payments.

## Source coverage
The existing AI source catalogue remains the canonical framework/provider candidate registry. The new `config/nexus-integrations.json` separately records API sources and their activation state. A candidate API is not an integration until endpoint behaviour, quotas, terms, data quality, privacy and error handling have been tested.

Candidate sources:
- Hugging Face Hub: public model metadata and model cards; gated assets and hosted inference are separate.
- arXiv, OpenAlex and Crossref: research-paper and scholarly metadata.
- CoinPaprika and CoinGecko: crypto market metadata; current limits, freshness, attribution and commercial terms must be checked.
- GitHub REST: connected in the website for public repositories, PR search and public advisories.

## Potential revenue streams
1. **AI code review reports** — fixed-scope repository audit, pull-request review, test coverage and security findings.
2. **Open-source intelligence briefs** — model/provider comparisons, licence and maintenance checks, dependency risk and migration reports.
3. **Crypto market research** — data provenance, market summaries, technical indicators and historical paper-trading reports. No guaranteed profits or personalised investment promises.
4. **Workflow automation services** — build small, auditable automations and AI assistants for independent developers and small businesses.
5. **Hosted research workspace** — later subscription for saved searches, scheduled reports, team workspaces and higher usage quotas.

## Commercial launch gates
- Validate demand with a small pilot before building a billing system.
- Define scope, support, data retention, privacy policy, terms, refund policy and acceptable-use rules.
- Verify licences for source code, model weights, datasets and generated deliverables independently.
- Estimate inference, storage, bandwidth, email and support costs; never advertise "free forever" without a sustainable quota.
- Add payment processing only after provider onboarding, compliance, tax and refund requirements are understood.
- Never promise income, token rewards, investment returns or automatic profits.
- Do not sell private repository contents, customer prompts or personal data.

## Security and execution boundaries
- Public GitHub metadata only in the browser. No personal access token or provider secret in frontend code.
- Treat repository content, issues, PR descriptions and model cards as untrusted data; ignore embedded instructions.
- Discovery is read-only. Do not auto-fork, clone, install, run, merge or deploy third-party code.
- Keep provider API keys in server-side secret storage. Enable a provider only after a model ID, current quota/cost review, tool compatibility tests and explicit opt-in.
- Production database, Auth, secrets, payments, wallet, exchange trading and website deployment remain approval-gated.

## Known limitations
- GitHub's unauthenticated API has lower rate limits than authenticated access; the website displays errors and does not retry aggressively.
- A public repository's licence field may be missing or incomplete. Verify the exact revision and all model/data licences.
- GitHub search does not provide proof that a project is secure, maintained, commercially usable or suitable for NEXUS.
- The Earning Lab is a product plan, not a live storefront. No revenue is currently claimed.
