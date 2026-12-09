# NOVARA Security Hardening Baseline

This document records the security controls and verification baseline for the NOVARA Telegram Mini App. It is an engineering checklist, not a certification or a promise that the system is immune to attacks.

## Reference baseline

- OWASP Application Security Verification Standard (ASVS) 5.0.0: https://github.com/OWASP/ASVS
- OWASP GitHub Actions Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/GitHub_Actions_Security_Cheat_Sheet.html
- Supabase production security checklist: https://supabase.com/docs/guides/security/production-checklist
- Supabase Row Level Security guide: https://supabase.com/docs/guides/database/postgres/row-level-security

## Authentication and sessions

- Accept only Telegram WebApp `initData`; never trust `initDataUnsafe` or browser-supplied user IDs.
- Verify Telegram HMAC on the Worker using the bot token held only as a server secret.
- Reject stale/future timestamps, malformed users, duplicate query fields and invalid signatures.
- Issue short-lived HMAC-signed sessions; never store session tokens in localStorage/sessionStorage.
- Require JSON content type and enforce request-body size limits.
- Do not use fingerprint, face recognition, biometric APIs, biometric tokens or biometric permissions.
- Telegram account uniqueness is not proof of one-human uniqueness: a person can control multiple Telegram accounts.

## Database and authorization

- Keep exposed NOVARA tables under RLS with direct `anon` and `authenticated` grants revoked.
- Call database RPCs only from the Worker with server-side credentials.
- Keep privileged RPCs `SECURITY DEFINER` only where required, with empty `search_path`, fixed schema-qualified object references, and EXECUTE restricted to `service_role`.
- Preserve server-authoritative points, transaction locks, idempotency, cooldowns and daily limits.
- Keep Production and Audit Production changes behind a separately reviewed release migration.

## Abuse and audit

- Verify Cloudflare Turnstile Siteverify server-side, including success, action and hostname.
- Do not award points based on client values.
- Fail closed on session issuance when the required security audit event cannot be written.
- Keep audit payloads bounded and avoid storing bot tokens, session tokens, raw initData or personal profile details.

## CI and supply chain

- NOVARA Security CI: policy invariants, auth/game tests, syntax and HTML validation.
- Gitleaks: full available Git history scan.
- CodeQL: JavaScript/TypeScript and GitHub Actions static analysis.
- zizmor: GitHub Actions workflow security analysis.
- Dependabot: weekly npm and GitHub Actions dependency update checks.
- Pin third-party workflow actions to immutable commit SHAs where practical; keep pins updated through review.

## Required release evidence

- [ ] Latest Security CI passes.
- [ ] Latest full-history Gitleaks scan passes.
- [ ] Latest CodeQL and zizmor results reviewed; no unresolved critical/high findings.
- [ ] Isolated Preview E2E passes against Staging Primary and Audit databases.
- [ ] Valid Telegram Mini App login is tested by the owner in Telegram; forged/stale initData is rejected.
- [ ] Audit event insertion is verified for all active event codes.
- [ ] Production Primary and Audit schema compatibility is verified without modifying Production during staging tests.
- [ ] Backup restore and rollback procedure are verified.
- [ ] Production readiness flag remains false until every gate is closed and release approval is explicit.

## Known limitations to close before Production

- The Telegram initData can be replayed during its short validity window if an attacker steals it. Keep the window short and prevent leakage; a server-side one-time/revocable session registry is a separate follow-up if the threat model requires it.
- Telegram account identity cannot prove one natural person or one physical device without an additional factor. Fingerprint/biometric checks have been removed by product decision.
- Staging and Production audit schemas must both accept the new Telegram account event codes. Only Staging is changed by the current migration.
- Actual Telegram login and human gameplay have not been proven by automated fake-initData tests.

