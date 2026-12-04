# NEXUS Game Account Link Edge Function

Deployed function: `nexus-game-account-link` v2. The function manually validates NEXUS bearer sessions with `auth.getUser()` on all authenticated routes.

## Required server-only secrets

- `NEXUS_GAME_TOKEN_ENCRYPTION_KEY`: base64 encoding of 32 random bytes for AES-256-GCM.
- `NEXUS_GAME_OAUTH_PROVIDERS_JSON`: publisher-approved provider configuration; exact schema and callback contract are in `docs/NEXUS_OFFICIAL_ACCOUNT_LINKING.md`.

Neither secret is configured yet, and no publisher client/provider is registered. The provider list is empty, so a live external OAuth handshake has not been completed.

## Routes and safeguards

- `POST ?route=start`: session-authenticated start-link; issues Authorization Code + PKCE S256 request and 5-minute one-time state.
- `GET ?route=callback&game=...`: validates exact redirect, approved HTTPS domains, consumes state once, exchanges the code, calls provider userinfo and stores only AES-GCM-encrypted tokens.
- `GET ?route=providers`: returns configured providers only after registry/evidence checks.
- `GET ?route=status`: returns the signed-in user's non-secret account-link metadata.
- `POST ?route=disconnect`: deletes encrypted tokens and marks the owner link revoked.

Requests/responses are size-bounded, timeouts are applied, redirects are rejected, and tokens never enter browser storage or logs. Provider sign-up is not generically automated; a separate official registration API and certified adapter are required.
