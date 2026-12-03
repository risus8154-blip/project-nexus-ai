# NEXUS Official Account-Linking Broker

## Purpose
Provide one reusable OAuth 2.0 Authorization Code + PKCE (S256) broker for publishers that officially support account linking. This is not a universal login scraper and does not create accounts by filling arbitrary website forms.

## Provider eligibility
A provider is eligible only when its official documentation confirms OAuth/account-linking support, the exact redirect flow is supported, and the publisher's terms permit the intended integration. No unofficial login endpoints, password collection, session-cookie scraping, or browser automation.

## Flow
1. NEXUS selects a certified provider manifest and verifies fresh official OAuth documentation.
2. The signed-in NEXUS user starts a one-time provider connection. Standing consent may cover routine future refreshes within the granted scopes, but not new scopes or financial actions.
3. Server generates PKCE verifier and random state using Web Crypto; persist both in a short-lived encrypted server-side record bound to user ID, provider ID, exact registered redirect URI, and expiry. Authorization host and redirect URI must match the certified manifest allowlists exactly.
4. Browser is redirected to the publisher's official HTTPS authorization endpoint with S256 challenge and state. No client secret or verifier goes to the browser.
5. Callback validates exact state, expiry, one-time consumption, provider identity, redirect URI, and authorization code format.
6. Server exchanges code at the documented HTTPS token endpoint. Tokens are encrypted at rest in a dedicated server-side secret store; never store them in localStorage, task config, logs, analytics, or chat.
7. Store only token reference, scopes, issuer, expiry, and connection status in ordinary database rows. Refresh tokens rotate securely and are revoked/deleted on disconnect.
8. Worker receives a narrowly scoped token reference, never raw credentials. Every adapter request uses fixed official host/path allowlists.

## Human-required steps
Publisher-hosted email/phone verification, MFA, CAPTCHA, age/identity checks, and other legally required verification remain with the user/provider. NEXUS pauses that provider connection rather than bypassing or fabricating identity.

## Current implementation status
- PKCE S256 request and callback-state validation helpers are implemented as source-level primitives; helper rejects authorization hosts and redirect URIs not in explicit allowlists.
- A production broker endpoint, encrypted token vault, provider registrations/client IDs, and live OAuth tests are not implemented.
- No provider account has been linked and no credentials are stored by this change.
