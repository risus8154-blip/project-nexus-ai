# NEXUS Web3 Game Discovery

## Current discovery implementation

The Web3 Games Center calls the source-only Supabase Edge Function:

`nexus-game-discovery`

The endpoint verifies the user's Supabase access token against the Auth user endpoint, then queries three fixed Google News RSS searches:

1. Web3 game pre-registration, registration windows and playtests.
2. Web3 game launches, releases, early access and open beta.
3. Upcoming Web3 games, roadmaps, testnets, alpha and beta.

Only HTTPS Google News RSS links are accepted as item URLs. Feed redirects are rejected, responses are size-bounded, each request has a timeout, and the frontend displays the publisher, publication timestamp, observed timestamp and classification clues.

## Classification semantics

The endpoint returns candidate labels only:
- `prereg_candidate`
- `upcoming_candidate`
- `live_beta_candidate`
- `news`

Every result has `verification_status: unverified`. Classification uses headline/snippet keyword evidence, not official publisher confirmation. An article publication date is not treated as a game's launch date. The dashboard does not infer a registration deadline.

The current dashboard runs discovery when the user opens the Web3 Games Center or clicks **Discover latest leads**. It is not a background 24×7 scanner.

## Public directory links

The dashboard also points to public game directories for broader manual catalog research:
- JRPG: https://jrpg.com/games/
- PlayToEarn newest games: https://playtoearn.com/new-blockchaingames?direction=desc&sort=status_id
- GAMES.GG: https://games.gg/
- Magic Square upcoming catalogue: https://magicsquare.io/store/upcoming
- Ethereum gaming ecosystem: https://ethereum.org/gaming/

These directory pages are links only. This release does not scrape pages or assume that undocumented APIs are available.

## Deployment / scheduler status

- The Edge Function source and parser tests are committed in the feature branch.
- The function is not deployed to Supabase yet.
- It is not scheduled with Supabase Cron and does not run while the user is offline.
- The dashboard function call requires the user to be signed in.
- No database schema or RLS policies were changed.
- No game account registration, gameplay automation, CAPTCHA/anti-cheat bypass, reward claim or wallet signing is implemented.

Supabase documents that Cron can invoke Edge Functions on a recurring schedule using pg_cron and pg_net, with service authentication stored in Vault. Scheduling must be configured deliberately, tested, monitored and cost/plan checked before enabling it: https://supabase.com/docs/guides/functions/schedule-functions

## Future data model

Before cloud-persisting game catalogues and watchlists, design and test additive tables for:
- source registry and per-source health/run history;
- normalized game catalogue and external source identifiers;
- status change history with observed-at and evidence URLs;
- per-user watchlist, strategy notes, task progress and notification preferences;
- per-game integration capability and publisher permission evidence.

User-owned rows must use RLS with explicit ownership predicates. Public discovery records must retain source provenance and never overwrite a human-verified status with a headline-derived guess. Do not apply a production migration until the incomplete historical schema/migration ledger has been reconciled and the new schema is tested in an isolated environment.

## Safe automation capability model

Every game connector must be classified before activation:
- **Discovery-only:** public metadata and news monitoring.
- **Read-only:** user-authorized profile, balance or progress reads through official APIs.
- **Official action API:** an action is documented and allowed by the publisher's terms.
- **Manual-only:** browser game play or actions with no allowed automation interface.

A connector is not eligible for autonomous operation merely because its page can be automated. Never bypass CAPTCHA, anti-cheat, access controls, rate limits, KYC or account eligibility checks. Do not mass-register accounts. Wallets must use least-privilege access; no seed phrase/private key capture or blind signing. Any on-chain write, approval, claim, bridge, transfer or paid action requires a human-reviewed transaction preview and explicit confirmation.

## Test coverage

`discovery_test.ts` checks fixed sources, candidate classification, exact-host HTTPS link restrictions, publisher/date preservation, unverified status, malformed records and bounded feed reads.
