# NEXUS Official Game Account Linking

## Production status (2026-12-04)

The server-side Edge Function `nexus-game-account-link` is deployed (v2). It supports authenticated provider discovery, OAuth Authorization Code + PKCE S256 initiation, short-lived one-time state, HTTPS allowlists, exact callback URI matching, server-side AES-256-GCM encryption, account status and disconnect.

The production function is deliberately fail-closed. No publisher OAuth provider has been registered in `NEXUS_GAME_OAUTH_PROVIDERS_JSON`, and `NEXUS_GAME_TOKEN_ENCRYPTION_KEY` has not been configured. Consequently, no game account has been linked and the account-link flow has not passed a live provider handshake. The UI displays only provider integrations which have current official documentation and an active registry record.

## Secure function secrets

Configure these values only in the Supabase project Edge Function secrets interface; never commit them or paste them into ChatGPT:

- `NEXUS_GAME_TOKEN_ENCRYPTION_KEY`: base64 encoding of exactly 32 random bytes, used for AES-GCM encryption of PKCE verifiers and access/refresh tokens.
- `NEXUS_GAME_OAUTH_PROVIDERS_JSON`: provider-specific configuration object. Each key is an existing `game_slug` in `nexus_game_agent_registry`.

Provider object contract:

```json
{
  "publisher-game-slug": {
    "displayName": "Publisher Game",
    "officialDomains": ["publisher.example"],
    "authorizationEndpoint": "https://auth.publisher.example/oauth/authorize",
    "tokenEndpoint": "https://auth.publisher.example/oauth/token",
    "userinfoEndpoint": "https://auth.publisher.example/oauth/userinfo",
    "clientId": "registered-client-id",
    "clientSecret": "registered-client-secret",
    "clientAuthMethod": "client_secret_basic",
    "scopes": ["openid", "profile"],
    "subjectClaim": "sub",
    "displayNameClaim": "name",
    "redirectUri": "EXACT_SUPABASE_CALLBACK_URI"
  }
}
```

For an officially registered public PKCE client, set `clientAuthMethod` to `none` and omit `clientSecret`. Confidential clients must use the publisher's registered `client_secret_basic` or `client_secret_post` method. Use only endpoints and scopes in publisher documentation. All endpoints must be HTTPS under the publisher's approved domain. The redirect URI must exactly match:

`https://<your-project-ref>.supabase.co/functions/v1/nexus-game-account-link?route=callback&game=<game_slug>`

The provider game must also be registered in `nexus_game_agent_registry` with `active=true`, a matching `official_domain`, official API docs URL, and non-expired evidence.

## Routes

- `POST ?route=start`: authenticated NEXUS session; body `{"action":"start_link","game_slug":"..."}`. Returns only the publisher authorization URL and five-minute expiry.
- `GET ?route=callback&game=...`: validates single-use state, exchanges code, calls publisher userinfo and persists encrypted tokens plus minimal account metadata.
- `GET ?route=providers`: authenticated list of configured providers whose current official evidence passes checks.
- `GET ?route=status`: returns only the signed-in user's linked account metadata and scopes.
- `POST ?route=disconnect`: deletes encrypted tokens and marks that user's connection revoked.

The OAuth verifier and tokens are never sent to browser storage, task payloads, logs, or API responses. Browser-visible account rows contain no token fields. Network redirects are rejected and request/response bodies are bounded.

## Sign-in vs sign-up

This broker links an existing publisher account through its official authorization flow. It does not automate arbitrary registration forms. A publisher-hosted sign-up can be used only when the provider itself supports that action in its official flow. A separate `account_registration` adapter requires a documented official registration API, fresh evidence, a certified adapter, and explicit standing user scope. No such game-specific signup integration is currently enabled.

For Splinterlands, the installed adapter is public balance monitoring only. The official account uses Hive Keychain or another publisher-documented login path; NEXUS never requests posting keys, active keys, private keys, seed phrases or signatures. No Splinterlands OAuth/registration provider is configured.

## Live test gate

Before linking production accounts, register one publisher OAuth client and redirect URI, configure the two secrets, create a dedicated permitted test account, test state mismatch/replay/expiry and disconnection, confirm token rotation/revocation, and obtain a successful provider test handshake. If the publisher has no OAuth or documented account-linking API, that game remains unlinked in NEXUS.
