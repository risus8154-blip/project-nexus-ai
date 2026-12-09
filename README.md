# NOVARA

**NOVARA is a Telegram Mini App with one simple human-operated tap game, server-authoritative off-chain points and a read-only AI security review team.**

## Product boundary

- One Telegram Mini App game: human-operated tap gameplay.
- Authentication uses server-verified Telegram `initData` only.
- No fingerprint, biometric, face recognition, physical-device identity or device-binding requirement.
- One NOVARA player record per verified Telegram user ID. This does not prove one human owns only one Telegram account.
- Server-authoritative off-chain points with idempotency, cooldown, daily cap and Cloudflare Turnstile verification.
- AI security reviewers inspect code, configuration, tests and security evidence only.
- Free-first deployment on Cloudflare Workers and Supabase, subject to available quotas.

This project does **not** include crypto trading, market intelligence, airdrops, rewards research, game discovery, third-party game automation, Fractal Arena, wallet connections, token launch, withdrawals or real-money functionality.

## Security facts

Telegram Mini App `initData` is untrusted until the Worker verifies its HMAC and freshness using the bot token. The Worker then binds the verified Telegram user ID in `novara_telegram_account_bindings` and issues a short-lived signed session. Session tokens are kept in memory only; the browser never decides the user's ID or point balance.

All NOVARA tables use RLS. Direct `anon` and `authenticated` table grants are revoked. The four game RPCs are executable only by `service_role` and use an empty `search_path`. Security-event writes fail closed before a session is issued.

AI agents are read-only reviewers. They cannot access production secrets, modify production databases, ban users, merge pull requests or deploy.

## Supabase environments

- **NOVARA Staging:** `hzritlnejleigokmrimy` — combined gameplay and audit schema.
- **NOVARA Production Primary:** `elsgnfjsvrbrkbakojno` — gameplay schema.
- **NOVARA Production Audit:** `pnhdychwvhbbdcrfxvny` — audit schema.

The old NEXUS Supabase project and its data are separate and have not been modified by this NOVARA work.

## Repository layout

- `index.html`: Telegram Mini App shell.
- `scripts/novara-miniapp.js`: Telegram `initData` login, in-memory session and game UI.
- `worker/index.js`: Telegram HMAC verification, signed sessions, Turnstile and server-side game API.
- `supabase/changes/novara_core_schema_preview.sql`: clean Telegram-account-only gameplay schema blueprint.
- `supabase/changes/novara_telegram_account_only.sql`: upgrade from the legacy device/biometric schema; applied and verified on Staging only.
- `supabase/changes/novara_audit_schema.sql` and `novara_telegram_audit_events.sql`: audit schema and Telegram event-code migration.
- `config/novara-security-team.json`: read-only AI security roles and permissions.
- `docs/NOVARA_*.md`: product scope, architecture, release gates and security baseline.

Historical SQL under `supabase/migrations/` is retained as audit history.

## Local validation

Requires Node.js 22+.

```sh
npm run check:novara
npm run test:novara
npm run check:html
npm run check:worker
```

## Release status

The current branch is a release candidate and PR #134 is still open. The isolated Cloudflare Preview and automated security checks are being verified; the E2E workflow runs unit and API security checks five times sequentially. A real valid Telegram login and gameplay test is still required. Production Audit migration, main-branch protection and explicit production release approval remain outstanding. `NOVARA_PRODUCTION_READY=false`; no Production database migration or Production Worker deployment has been performed.
