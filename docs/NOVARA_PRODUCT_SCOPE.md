# NOVARA product scope

## One product only

NOVARA is a Telegram Mini App with one simple tap game, server-verified off-chain points and a dedicated multi-agent AI security review team.

### Included
- Telegram Mini App launch and server-verified Telegram identity.
- Fingerprint-only Telegram BiometricManager gate.
- One Telegram user ID per player and one registered biometric device ID per player.
- Short-lived signed game sessions held in memory by the Mini App.
- One server-authoritative point per accepted tap, with idempotency, cooldown and daily cap.
- Security event/finding records and read-only AI review roles.
- Simple balance and daily-points display.

### Explicitly excluded
Crypto markets, exchange connectors, paper/live trading, wallets, token launch, withdrawals, airdrops, rewards research, game discovery, third-party game accounts, game autoplay, Fractal Arena, other-game permission checks, leaderboards with cash value, and unrelated integrations.

## Fingerprint and account uniqueness

The client must check Telegram BiometricManager.isBiometricAvailable and require biometricType === "finger". If fingerprint biometrics are unavailable, the user cannot earn points. No face, PIN, password or browser fallback is permitted.

The backend binds one Telegram user ID to one hashed Telegram biometric device ID, and one device ID to one Telegram user. A device change requires a reviewed account-recovery procedure.

This does not prove one natural person worldwide. A person may create another Telegram account or use another device. NOVARA must not claim otherwise, and must never store raw fingerprints or biometric templates.

## Points

Points are an internal, off-chain game counter with no cash, token, redemption or transfer value in this release. The server/database is the sole authority. A point is awarded only by the atomic server-side function after checking device binding, idempotency, cooldown and the daily cap.

## Release gates

No production launch until Telegram bot secrets are configured, the schema preview is reconciled with the correct Supabase project, RLS/permissions are reviewed, automated tests pass, a backup and rollback plan exist, and a real Telegram fingerprint-capable device test is completed.
