# NOVARA community update policy

## Planned cadence

All times are India Standard Time (IST, UTC+05:30).

- Daily, 9:00 PM: aggregate miners, successful mining claims, mining units issued, referral units distributed and remaining game pool.
- Sunday, 6:00 PM: weekly development summary, completed features, test status, known limitations and next approved work.
- First day of each month, 9:00 PM: monthly supply/reward summary, active community statistics and security/release summary.

A single scheduled job may build the relevant daily/weekly/monthly message from the same approved data source.

## Data source

The community announcer reads only the NOVARA public aggregate statistics endpoint. It must never publish Telegram IDs, usernames, referral codes, individual balances or private security events.

## Message accuracy

Every report must distinguish:
- LIVE: verified by current Production endpoint or deployment record.
- TESTING: deployed only to Staging and not available to all players.
- PLANNED: documented but not implemented.
- NOT DECIDED: supply, token or launch matters without an approved decision.

The announcer must not invent token price, ticker, exchange listing, launch date, blockchain, remaining-supply allocation, partnership or reward guarantees.

## Operational requirements

- The bot posts only to the explicitly configured community chat/channel ID.
- Bot token and community chat ID are GitHub Actions secrets or server-side Worker secrets, never committed.
- The community bot needs only permission to post messages in the target chat.
- If the public endpoint, bot token or chat ID is unavailable, the job skips safely and reports a workflow warning; it must not post fabricated numbers.
- Manual test mode may be used before the first automated post.
- Posting cadence can be changed later without modifying mining or referral accounting.

## Current activation status

Automation files are being prepared in the feature branch. Actual automatic group posting is not active until the branch is reviewed/merged, the community chat ID secret is configured, the aggregate endpoint is deployed, and the scheduled job is verified.
