# NOVARA roadmap

## Current production baseline

The existing Telegram Mini App and Worker are already deployed. Production should remain on its current version while this feature branch is reviewed and tested.

## Development phase — mining, referral and supply dashboard

- Replace repeated tap scoring with server-authoritative hourly claims.
- Award 1 in-game unit per successful claim.
- Limit mining to 12 successful claims in a rolling 24-hour window.
- Keep missed claims from accumulating.
- Add immutable first-invite referral attribution and a maximum seven-level referral tree.
- Keep the proposed seven-level commission rates visible as a design proposal; keep all payouts disabled pending Indian legal review and separate approval.
- Pay mining and referral credits from one 3B game pool with a hard no-overspend check.
- Display proposed 10B total and 3B game allocation, pool use, remaining pool and aggregate issue totals.
- Preserve the historical points ledger without converting or deleting old points.
- Add aggregate-only statistics for transparent community reports.
- Validate the schema and all feature paths in Staging before any Production release.

## Product roadmap shown in the Mini App

### Live foundation
- Telegram Mini App with server-verified Telegram identity and short-lived sessions.
- Cloudflare Turnstile anti-abuse checks.
- Cloudflare Worker backend with Supabase Primary and Audit logging.
- Read-only AI security reviewers. Agents cannot deploy, merge, access production secrets, or alter player balances.

### Current development
- Server-authoritative mining: one in-game unit per successful hourly claim, maximum 12 claims in a rolling 24-hour window; missed claims do not accumulate.
- First-inviter-only referral attribution and seven-level network tracking.
- Supply dashboard with automatically refreshed aggregate game-pool counters.
- Referral commission payouts remain disabled by default pending Indian legal review and separate approval. Referral links/network tracking can be tested without paying commissions.

### Next reliability and transparency work
- Complete functional Staging checks for mining cooldown, daily cap, referral attribution, pool accounting and exhaustion.
- Complete database security/performance advisor review and backup/restore checks.
- Activate aggregate-only daily, weekly and monthly community reports after a dedicated announcement bot and community destination are configured.
- Improve gameplay, retention, accessibility and performance after core mining is stable.

### Later, not part of this release
- Consider advertisements only after the core game is stable and applicable platform/ad policies are reviewed.
- Research whether a real blockchain token is appropriate only after legal and economic review.
- If separately approved, decide the network, ticker, allocation, utility, vesting, contract, independent audit and release process.
- Wallets, transfers, withdrawals, conversion, exchange listing, price and launch date remain undecided and are not promised.

## Community transparency phase

- Publish daily aggregate activity reports.
- Publish a weekly development and release report.
- Publish a monthly supply and security report.
- Include only data returned by the approved aggregate statistics endpoint.
- Clearly label planned, testing, live and not-decided items.
- Never invent a price, listing, launch date, supply allocation or partnership.

## Future token research — not approved or scheduled

The product may later research a blockchain token, but this is not part of the present release. Open decisions include blockchain, token ticker, actual total supply implementation, allocation of the remaining 7B, utility, vesting, distribution, contract design, audit, legal review and launch process.

No wallet, withdrawal, exchange listing, price or conversion is promised.

## Release gates

1. Static policy, syntax, HTML and unit/security tests pass repeatedly.
2. Staging migration applies successfully and schema matches the migration.
3. Mining tests cover immediate first claim, hourly cooldown, 12-in-24h cap, non-accumulating missed windows, duplicate claim replay and pool exhaustion.
4. Referral tests cover up-to-seven-level attribution, immutable inviter binding, self-referral rejection, invalid/inactive codes, and zero commission credits while payouts are disabled. Any future enabled payout path must also prove no commission-on-commission.
5. Supply tests prove mining-only pool usage while referral payouts are disabled, and prove mining plus referral credits cannot exceed 3B if a separately approved future release enables payouts.
6. Supabase security/performance advisors are reviewed and critical issues resolved.
7. Staging Telegram gameplay and rollback/backup checks pass.
8. Production migration/deployment occurs only after a separate explicit approval.
