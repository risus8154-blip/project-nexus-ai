# NEXUS Web3 Opportunity & Defensive Security Intelligence

## Purpose
Prioritise legitimate earning opportunities from airdrops/quests, cash bug bounties, vulnerability disclosure programs, Web3 audit contests, grants and open-source contribution rewards. NEXUS helps research and organise opportunities; it does not guarantee eligibility or income.

## Opportunity categories
1. Airdrops and quests: Galxe, Layer3, Zealy, QuestN and project-run official campaigns.
2. Web2 bug bounties and VDPs: HackerOne, Bugcrowd and direct company programs.
3. Web3 security bounties: Immunefi, HackenProof and protocol-run programs.
4. Competitive audits: Cantina, Code4rena, Sherlock and other contest providers.
5. Open-source rewards: GitHub Sponsors, project grants and issue-specific bounties (verify each project's terms).
6. Ecosystem grants: official foundation grant pages; distinguish grants from personal bounty income.

## Opportunity data schema
Each opportunity record should capture:
- name, category, platform, official_campaign_url, canonical_project_domain
- discovery_source, first_seen_at, last_verified_at, status
- reward_type (cash/token/points/grant/swag), minimum_reward, maximum_reward, currency
- reward_pool, vesting, payout_threshold, claim_fee, contest_entry_fee_or_stake
- eligibility_country, KYC_required, wallet_network, deadline, required_tasks
- scope_assets, excluded_assets, allowed_testing, prohibited_testing, safe_harbor_url
- anti_sybil_rules, identity_verification, source_evidence, confidence
- estimated_hours, estimated_cost, risk_score, expected_value_after_costs
- user_status (watching/eligible/in_progress/submitted/paid/rejected/expired)
- notes and evidence references

Do not infer a token price, payout probability, eligibility or reward pool if the official source does not state it. Clearly mark unknown fields. Do not treat maximum reward as expected income.

## Ranking model
Use a transparent score, not a promise:
- legitimacy and source confidence
- reward type and verified available pool
- eligibility fit and deadline
- expected time and transaction/entry costs
- vesting and claim restrictions
- smart-contract/wallet permissions and privacy risk
- likelihood of meaningful completion based on documented requirements (never fabricated)

Show gross maximum separately from estimated net value. Avoid paying fees or staking funds merely to enter an opportunity without a separate explicit user decision. Do not recommend campaigns requiring seed phrases, private keys, suspicious approvals, remote-access software or unexplained deposits.

## Safe participation workflow
1. Discover from an official platform or official project announcement.
2. Resolve the canonical domain using trusted project links.
3. Cross-check campaign identity, contract addresses, social accounts and announcement history.
4. Read the complete rules, exclusions, deadlines, KYC, country and anti-sybil policy.
5. Estimate time, fees, vesting, payout threshold and risks.
6. Record the opportunity and evidence with a last-verified timestamp.
7. Let the user choose whether to participate; never auto-connect wallets, sign messages, approve token spend or submit personal information.
8. Track task completion and proof locally; do not fake engagement or sybil identities.
9. Verify reward distribution independently; mark paid only with evidence.

## Bug bounty research workflow
1. Discover programs from official platform directories.
2. Read the program's full policy, asset scope, exclusions, safe harbor, rate limits, prohibited tests and disclosure rules.
3. Store the exact in-scope asset and policy version/date before any test.
4. Prefer passive code review, dependency analysis, local reproduction and isolated labs first.
5. Run only non-destructive checks expressly allowed by the program; configure scope and rate limits.
6. Stop at minimum evidence needed. Do not access, copy, modify or disclose other users' data.
7. Produce a report with title, affected in-scope asset, impact, prerequisites, reproducible steps, minimal evidence, remediation and limitations.
8. Human review before any submission. NEXUS does not automatically submit reports.

## Defensive security tool catalogue
- OWASP WSTG and ASVS: methodology and verification requirements.
- OWASP ZAP: web application scanning in owned/authorised environments.
- Semgrep: static analysis and secure coding checks.
- Gitleaks: secret detection.
- Trivy and OSV-Scanner: dependency, container and configuration vulnerability checks.
- Slither: Solidity static analysis.
- Echidna and Foundry: property-based and unit testing in local smart-contract environments.
- SBOM generation and dependency review; signed build provenance where supported.

Tools must run with least privilege. Never run untrusted repository code in production. Use isolated disposable sandboxes for tests that execute code, with no production secrets, restricted network, bounded CPU/memory/time and a clean reset.

## Explicitly excluded
- Unauthorised scanning or exploitation of arbitrary public targets.
- Credential theft, phishing, malware, persistence, stealth/evasion, botnets, destructive actions, denial-of-service and data exfiltration.
- Wallet seed phrase/private-key collection, blind signing, unreviewed token approvals or automatic claims.
- Fake identities, sybil farming, wash activity, spam referrals or manipulation of project metrics.
- Automatic bounty report submission or real-money financial transactions.

## Website implementation status
The command-centre page contains curated official entry links and static safe workflow guidance. It is not a live campaign database, does not crawl third-party sites, does not connect wallets and does not execute scanners. Live feeds require source-by-source API terms, authentication, quota, provenance and privacy review.

## Next technical stages
A. Build a read-only opportunity ingestion layer from permitted APIs/feeds and official sources, with deduplication and freshness.
B. Add personal tracker tables with strict per-user RLS, evidence URLs and reminder status; do not store private keys or seed phrases.
C. Add a safe-scope registry and policy version capture.
D. Add local/static defensive analysis integrations and isolated lab runners; no arbitrary public target scan.
E. Add report drafting with evidence and human review.
F. Add reward verification and a realised-income ledger; never estimate unrealised rewards as earnings.

## Source references
- HackerOne researcher discovery and scope guidance: https://docs.hackerone.com/en/articles/8369900-opportunity-discovery and https://docs.hackerone.com/en/articles/8494552-defining-scope
- Bugcrowd program participation and scope: https://docs.bugcrowd.com/researchers/participating-in-program/finding-program/
- Immunefi programs and bounty rules: https://immunefi.com/
- Galxe Earndrop rules: https://help.galxe.com/en/articles/11123116-how-to-join-galxe-earndrop
- OWASP Web Security Testing Guide: https://owasp.org/www-project-web-security-testing-guide/
- OWASP ASVS: https://asvs.owasp.org/
