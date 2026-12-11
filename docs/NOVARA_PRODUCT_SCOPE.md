# NOVARA product scope

## One product only

NOVARA is a Telegram Mini App with one simple tap game, server-verified off-chain points and a dedicated multi-agent AI security review team.

### Included

- Telegram Mini App launch and server-verified Telegram identity.
- Server-verified Telegram `initData` sign-in.
- One NOVARA player record per verified Telegram user ID.
- Short-lived signed game sessions held in memory by the Mini App.
- One server-authoritative point per accepted tap, with idempotency, cooldown and daily cap.
- Cloudflare Turnstile validation through Siteverify before a protected challenge is marked solved.
- Security event/finding records and read-only AI review roles.
- Simple balance and daily-points display.

### Explicitly excluded

Crypto markets, exchange connectors, paper/live trading, wallets, token launch, withdrawals, airdrops, rewards research, game discovery, third-party game accounts, game autoplay, Fractal Arena, other-game permission checks, leaderboards with cash value, fingerprint/biometric checks, physical-device uniqueness, and unrelated integrations.

## Telegram account uniqueness

The Worker verifies Telegram `initData` using the bot token and rejects forged, stale, malformed, duplicate-field or future-dated sessions. A verified Telegram user ID maps to one NOVARA player record. This prevents duplicate player rows for the same Telegram account, but does not prove one natural person worldwide: a person may use multiple Telegram accounts. NOVARA does not use fingerprint, face recognition, biometric tokens or device binding.

## Points

Points are an internal, off-chain game counter with no cash, token, redemption or transfer value in this release. The server/database is the sole authority. A point is awarded only by the atomic server-side function after checking the Telegram account binding, idempotency key, cooldown, daily cap and any pending Turnstile challenge.

## Release gates

No production launch until a valid Telegram Mini App login and gameplay smoke test pass, the Production Audit migration is applied after explicit release approval, branch protection is enabled, the encrypted backup/restore and rollback gates pass, and live health checks pass. `NOVARA_PRODUCTION_READY` remains false until the release is explicitly approved.
