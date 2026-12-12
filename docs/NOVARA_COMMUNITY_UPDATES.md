# NOVARA community update policy

## Planned cadence

All times are India Standard Time (IST, UTC+05:30).

- Daily, 9:00 PM: aggregate miners, successful mining claims, mining units issued, referral units distributed and remaining game pool, plus approved roadmap status.
- Sunday, 6:00 PM: weekly development summary, completed features, test status, known limitations and next approved work.
- First day of each month, 9:00 PM: monthly supply/reward summary, active community statistics and security/release summary.
- Immediately after an approved roadmap/tokenomics/public-roadmap change is merged to main: a roadmap-only update. This report uses the reviewed roadmap file and does not require the Production statistics endpoint.

A single scheduled job builds the relevant daily/weekly/monthly message from the approved data sources. The push trigger is restricted to the public tokenomics/roadmap and public roadmap status file.

## Supply allocation transparency

Every roadmap or tokenomics report includes the proposed 10B category split:
- Game mining and game rewards: 3B (30%) — the only player-mineable/game allocation.
- NOVARA Cloud ecosystem: 2B (20%).
- Treasury and development: 1.5B (15%).
- Team and developers: 1B (10%).
- Liquidity: 1B (10%).
- Partnerships and marketing: 1B (10%).
- Security reserve: 500M (5%).

The report labels all seven buckets as proposed allocations, not minted or distributed balances. The 3B game cap must not be expanded by referral commissions; any separately approved future game/referral credits must fit inside it. The Cloud subscriptions payable-in-NOVARA plan and exchange-listing objective after full 3B game distribution are future goals, not live services or guaranteed outcomes.

## Data sources

- Aggregate counters come only from the NOVARA public aggregate statistics endpoint.
- Product status and milestones come only from config/novara-public-roadmap.json, which is reviewed like code.
- The announcer never publishes Telegram IDs, usernames, referral codes, individual balances or private security events.

## Message accuracy

Every report distinguishes:
- LIVE: verified as deployed and available to users.
- IN_DEVELOPMENT: being developed or tested, not available to all users.
- PROPOSED: a design proposal not yet finally approved or enabled.
- NOT_DECIDED: token/supply/launch matters without an approved decision.

The announcer must not invent token price, ticker, exchange listing, launch date, blockchain, remaining-supply allocation, partnership or reward guarantees.

## Operational requirements

- The bot posts only to the explicitly configured community chat/channel ID.
- Bot token and community chat ID are GitHub Actions secrets, never committed.
- Use a dedicated NOVARA announcement bot token, separate from the live gameplay bot token. The community bot needs only permission to post messages in the target chat.
- If the aggregate endpoint is unavailable, daily/weekly/monthly reports fail without sending fabricated numbers. A roadmap-only report uses the approved status file and does not require the aggregate endpoint.
- If bot credentials or chat ID are unavailable, the job skips safely with a warning.
- Manual test mode supports daily, weekly, monthly and roadmap messages.
- Posting cadence can be changed later without modifying mining or referral accounting.

## Activation status

The workflow and report publisher are prepared in the feature branch. Automatic posting remains inactive until a dedicated announcement bot token and the community chat ID are configured as Actions secrets. Actual automatic group posting is not active until this branch is reviewed/merged, the community chat ID secret is configured, and the aggregate endpoint is deployed. Roadmap-only reporting can activate when the workflow is merged and configured.
