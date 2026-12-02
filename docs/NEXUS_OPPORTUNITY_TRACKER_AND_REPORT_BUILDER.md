# NEXUS Opportunity Tracker and Report Builder

## What this adds
- Browser-local opportunity tracker for airdrops, quests, cash bug bounties, Web3 bounties, audit contests, grants and open-source rewards.
- Records official URL, category, deadline, estimated hours/cost, stated reward, notes and user-controlled status.
- CSV export for the user's own records.
- Structured security finding draft with asset/program, title, impact, prerequisites, minimal reproduction steps, remediation and limitations.
- No third-party platform login, API key, wallet connection, transaction signing, automatic claiming or report submission.

## Data and privacy
The prototype stores tracker records in the current browser's localStorage under `nexus_opportunity_tracker_v1`. It is not synced to Supabase and does not contain an account-level backup. Clearing browser data can remove the records. Never enter credentials, seed phrases, private keys, identity documents, third-party personal data or confidential vulnerability evidence.

The HTML escapes user-entered values before rendering. Campaign links must use HTTPS. The tracker does not scrape websites or assert that a campaign is genuine. The user must verify campaign identity, eligibility, country/KYC rules, anti-sybil terms, deadlines, reward pool, vesting and claim costs from the official policy.

## Reward accounting
A maximum advertised reward is not expected income. Unknown reward, eligibility, probability, token price, costs or vesting must remain unknown. Only mark a record "Paid (verified)" after independently confirming receipt. Never infer paid income from a task completion or token allocation.

## Security report workflow
- Capture the exact authorised asset and the current program policy.
- Test only within written scope and allowed methods.
- Prefer source review, dependency checks and local reproductions.
- Use only the minimum evidence needed; never access or retain other users' data.
- Human-review severity, impact, reproducibility and disclosure restrictions.
- Submit manually through the program's official channel after reviewing its current rules.

The report builder only drafts text. It does not run scans, create proof-of-concept payloads, contact a target or submit a report.

## Known limitations
- Local browser-only prototype; no multi-device sync, account persistence, live opportunity feeds, alerts, API integrations or verified reward database.
- CSV export and validated CSV import are available; import is limited to 1 MB and 500 rows per file.
- No automated scanner execution.
- No guaranteed earning or bounty outcome.

## Next safe stages
1. Review official source API terms and add read-only ingestion with provenance, freshness and rate limits.
2. Add authenticated per-user storage with strict RLS and no sensitive secrets.
3. Add reminder notifications with user consent.
4. Add isolated static-analysis jobs for this repository and local sample projects, not arbitrary public targets.
5. Add report export and manual review checklist.


## Opportunity diligence fields (added in the next stage)
The tracker now records reward type (`cash`, `stablecoin`, `token`, `points`, `grant`, or unknown), eligibility (`eligible`, `ineligible`, unclear, or unchecked), payout evidence (not verified, official terms checked, or independently verified past payout), and the date last checked. These are user-entered research notes, not automated verification. Existing local records remain readable; older records display safe fallback labels. CSV export includes the new fields. A verified past payout is not a guarantee of future payment, and points or token allocations are not cash income.

## Decision discipline
- Do not rank an opportunity as profitable solely from its maximum advertised reward.
- Treat unknown eligibility, payout terms, token liquidity, vesting, KYC, fees, and time cost as unresolved blockers.
- Re-check official terms immediately before participating; campaigns can change or close.
- Never connect a wallet or sign a transaction solely because a tracker field says eligible.


## CSV backup import
The tracker accepts CSV exports using the `name`, `url` and `type` headers. It accepts up to 1 MB and 500 rows per import, skips records without a name or valid HTTPS URL, constrains field lengths, and falls back to safe enum defaults for diligence/status fields. Imported records remain in the current browser's localStorage; this is not a cloud backup. Review imported records and re-check official campaign terms before acting.
