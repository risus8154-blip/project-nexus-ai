# NOVARA

**NOVARA is one simple Telegram Mini Game with server-verified points and a dedicated AI security team.**

## Product boundary

- One Telegram Mini App game: human-operated tap gameplay.
- Fingerprint-only biometric gate through Telegram's native BiometricManager; no face/PIN fallback for earning.
- One Telegram account per player and one registered Telegram biometric device per player.
- Server-authoritative, off-chain points with idempotency, cooldowns and a daily limit.
- Multiple AI security reviewers that inspect code, configuration, tests and security evidence only.
- Free-first deployment on the existing Cloudflare Worker and Supabase project, subject to available free quotas.

This project does **not** include crypto trading, market intelligence, airdrops, rewards research, game discovery, third-party game automation, Fractal Arena, wallet connections, token launch, withdrawals or real-money functionality.

## Security facts

Telegram Mini App initData is untrusted until the backend verifies its HMAC and freshness. The browser never decides a user's point balance. Biometric enrollment requires biometricType === "finger" and the backend binds one device identifier hash to one Telegram user. Raw fingerprint/face data is never received or stored.

A device fingerprint check is **not proof of one human worldwide**: a person may create or use another Telegram account on another device. NOVARA enforces one Telegram ID per account and one registered device per player, and uses risk review for suspicious activity. It does not promise impossible identity uniqueness.

AI agents are read-only reviewers. They can produce evidence-backed findings and proposed patches; they cannot access production secrets, write to production databases, ban users, merge PRs or deploy.

## Repository layout

- index.html: Telegram Mini App shell.
- scripts/novara-miniapp.js: fingerprint gate and game UI.
- worker/index.js: Telegram initData verification, short-lived sessions and server-side points API.
- supabase/changes/novara_core_schema_preview.sql: applied to Primary; includes guarded empty-table cleanup.
- supabase/changes/novara_audit_schema.sql: applied to RISUS1 for security events and AI findings.
- supabase/backups/primary_legacy_games_snapshot_2026-12-07.md: schema metadata snapshot, not a full physical backup.
- config/novara-security-team.json: security-only AI roles and permissions.
- docs/NOVARA_*.md: scope, architecture, setup and vetted upstream references.

Historical SQL under supabase/migrations/ is retained as audit history. It is not a deployment instruction and has not been rewritten or applied by this branch.

## Local validation

Requires Node.js 22+.

~~~~sh
npm run check:novara
npm run test:novara
npm run check:html
npm run check:worker
~~~~

## Not live yet

This branch is a reviewed implementation candidate. The Telegram bot token, Supabase service-role secret and session-signing secret must be added as Cloudflare Worker secrets (never committed). The preview SQL must be reviewed and applied to the confirmed database before gameplay can work. This branch has not been merged to main, deployed, or verified inside Telegram.
