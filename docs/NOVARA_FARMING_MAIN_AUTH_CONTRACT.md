# NOVARA Farming integration contract — main-based PR 0

## Scope and safety

This PR is documentation and isolated contract tests only. It does not add the Farming client, alter Worker routes, change SQL, run migrations, write to Staging or Production, or change Mining or wallet behavior.

The contract is derived from the current `main` branch Worker and tests. It is the integration boundary future Farming PRs must preserve.

## Existing identity and session contract

1. Telegram Mini App supplies raw `Telegram.WebApp.initData` to `POST /api/session`.
2. The Worker validates Telegram's HMAC signature, rejects duplicate fields, validates `auth_date` freshness and requires a valid Telegram user ID.
3. The Worker derives the identity from the verified Telegram payload. A client-provided user ID, player ID, wallet balance, token amount, inviter ID or age value is never an identity authority.
4. The Worker binds the verified Telegram user through the existing `novara_bind_telegram_account` RPC.
5. The Worker writes the account-bound security event to the separate Audit database. If the required audit write fails, it does not issue a session.
6. The Worker returns a signed session token with a 10-minute expiry. Authenticated API calls send it as `Authorization: Bearer <sessionToken>`.
7. The token's subject is the verified Telegram user ID. It is signed with `NOVARA_SESSION_SECRET`; the client must not create or modify it.

## Existing player and wallet boundary

- `POST /api/me` resolves the player from the signed session and calls `novara_get_player_stats`.
- The Worker applies the existing legacy wallet adjustment before returning the current player stats.
- Farming must consume the authenticated player context and existing NOVARA balance through server-owned Worker/RPC contracts. It must not create a second Telegram login, accept a client-selected player ID, or treat browser state as a token ledger.
- Any future Farming award, spend, sale, transfer or market settlement must be server-authoritative, idempotent where applicable, transactionally accounted and reconciled with the existing NOVARA balance/ledger. This PR does not define or implement those RPCs.

## Adult profile boundary

The existing profile route accepts a player name, age value and explicit adult attestation, then passes the signed-session Telegram user ID to the profile RPC. The current product documentation describes this as self-attestation, not independent identity or age verification. Farming must continue to rely on the server-side profile gate; hiding UI is not authorization.

## Required invariants for later Farming PRs

- Reuse the existing Telegram session and Worker trust boundary.
- Derive the player identity only from a verified signed session.
- Never accept client-supplied balances, NOVARA awards, prices, inventory quantities, XP or land ownership as authoritative.
- Do not bypass the existing adult-profile checks.
- Do not modify or duplicate Mining or wallet records as a shortcut.
- Keep all schema changes additive and Farming-owned; document how any Farming ledger reconciles with the existing NOVARA balance.
- Include RLS/grant review, transaction/concurrency tests, replay/idempotency tests and Mining/wallet regression tests before any migration or rollout.
- No Staging or Production writes, migrations, deployment or load testing are authorized by this contract.

## Main baseline

This PR is based directly on `main` at the time it was created. The relevant existing implementation is `worker/index.js` (`verifyTelegramInitData`, `createSessionToken`, `handleSession`, `sessionFromRequest`, `handleMe`) and the existing Worker security tests. Recheck the base commit and these contracts before each later phase; do not transplant the feature-branch migration history wholesale.
