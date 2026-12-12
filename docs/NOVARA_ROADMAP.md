# NOVARA roadmap

## Current production baseline

The existing Telegram Mini App and Worker are already deployed. Production should remain on its current version while this feature branch is reviewed and tested.

## Development phase — mining, referral and supply dashboard

- Replace repeated tap scoring with server-authoritative hourly claims.
- Award 1 in-game unit per successful claim.
- Limit mining to 12 successful claims in a rolling 24-hour window.
- Keep missed claims from accumulating.
- Add immutable first-invite referral attribution and a maximum seven-level referral tree.
- Apply the proposed commission rates only to successfully collected mining units.
- Pay mining and referral credits from one 3B game pool with a hard no-overspend check.
- Display proposed 10B total and 3B game allocation, pool use, remaining pool and aggregate issue totals.
- Preserve the historical points ledger without converting or deleting old points.
- Add aggregate-only statistics for transparent community reports.
- Validate the schema and all feature paths in Staging before any Production release.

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
4. Referral tests cover each of seven levels, immutable attribution, self-referral rejection, invalid codes, inactive inviters and no commission-on-commission.
5. Supply tests prove pool usage includes player and referral credits and cannot exceed 3B under concurrent claim attempts.
6. Supabase security/performance advisors are reviewed and critical issues resolved.
7. Staging Telegram gameplay and rollback/backup checks pass.
8. Production migration/deployment occurs only after a separate explicit approval.
