# NOVARA product scope

## One product only

NOVARA is a Telegram Mini App with one simple tap game, server-verified off-chain points and a dedicated multi-agent AI security review team.

### Included
- Telegram Mini App launch and server-verified Telegram identity.
- Server-verified Telegram initData sign-in; no fingerprint, biometric permission, or biometric data.
- One NOVARA player per verified Telegram user ID.
- Short-lived signed game sessions held in memory by the Mini App.
- One server-authoritative point per accepted tap, with idempotency, cooldown and daily cap.
- Security event/finding records and read-only AI review roles.
- Simple balance and daily-points display.

### Explicitly excluded
Crypto markets, exchange connectors, paper/live trading, wallets, token launch, withdrawals, airdrops, rewards research, game discovery, third-party game accounts, game autoplay, Fractal Arena, other-game permission checks, leaderboards with cash value, and unrelated integrations.

## Telegram account uniqueness

The Worker verifies Telegram initData using the bot token and rejects forged, stale, malformed, or future-dated sessions. A verified Telegram user ID maps to one NOVARA player record. This prevents duplicate player rows for the same Telegram account, but does not prove one natural person worldwide: a person may use multiple Telegram accounts. NOVARA does not use fingerprint, face recognition, biometric tokens, or biometric device binding.

## Points

Points are an internal, off-chain game counter with no cash, token, redemption or transfer value in this release. The server/database is the sole authority. A point is awarded only by the atomic server-side function after checking device binding, idempotency, cooldown and the daily cap.

## Release gates

No production launch until Telegram bot secrets are configured, the schema preview is reconciled with the correct Supabase project, RLS/permissions are reviewed, automated tests pass, a backup and rollback plan exist, and the Telegram Mini App launch, authenticated initData session, gameplay, database, security and rollback checks pass.
