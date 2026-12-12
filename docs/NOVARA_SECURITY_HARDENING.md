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
- Require every player to enter a display name, self-declared age of at least 18, and explicit adult attestation before gameplay. Enforce the gate in Worker and database RPCs, not only in browser code. Store only declared age and attestation time; do not collect DOB/ID documents in this flow.
- Require JSON content type and enforce request-body size limits.
- Do not use fingerprint, face recognition, biometric APIs, biometric tokens or biometric permissions.
- Telegram account uniqueness is not proof of one-human uniqueness: a person can control multiple Telegram accounts.

## Database and authorization

- Keep exposed NOVARA tables under RLS with direct `anon` and `authenticated` grants revoked.
- Call database RPCs only from the Worker with server-side credentials.
- Keep privileged RPCs `SECURITY DEFINER` only where required, with empty `search_path`, fixed schema-qualified object references, and EXECUTE restricted to `service_role`.
- Preserve the historical points ledger, and use a separate server-authoritative mining/referral token ledger with UUID idempotency, hourly cooldown, 12-per-rolling-24-hour cap, immutable one-time inviter attribution and a serialized 3B game-pool limit. Existing players with no inviter may add one code once from the Referral page; a linked inviter can never be replaced.
- Keep Production Primary and Audit Production changes behind separately reviewed migrations, backup/restore validation, legal review before any six-level commission payout is enabled and explicit release approval.

## Abuse and audit

- Verify Cloudflare Turnstile Siteverify server-side, including success, action and hostname.
- Do not award mining units or referral commissions based on client values. Each successful mining claim awards one unit, and any separately approved future upline commissions must be calculated server-side from the referred player's actual mined unit only; payouts remain disabled in this release.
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
- Staging mining verifies one unit per hour, rolling 12/24-hour limit, no missed-claim accumulation and idempotent replay.
- Staging adult-profile tests verify age 17 rejection, age 18 acceptance, existing-account onboarding and server-side mining/challenge rejection until profile completion.
- Staging referral tests verify six-level attribution, one-time late referral entry, immutable inviter, self-referral/cycle/depth rejection and payout-disabled accounting.
- Staging supply tests prove mining and referral rewards reconcile against the shared 3B pool without overspend.
- [ ] Audit event insertion is verified for all active event codes.
- [ ] Production Primary and Audit schema compatibility is verified without modifying Production during staging tests.
- [ ] Backup restore and rollback procedure are verified.
- [ ] Production readiness flag remains false until every gate is closed and release approval is explicit.

## Known limitations to close before Production

- The 18+ gate is based on a user attestation and server-side age value; it does not independently verify legal identity or age. Do not describe it as government-ID or DOB verification.

- Telegram initData can be replayed during its short validity window if an attacker steals it. Keep the window short and prevent leakage; a server-side revocable session registry is a separate follow-up if the threat model requires it.
- Six-level attribution can be used for network tracking while payouts remain disabled. Indian legal review and separate approval are required before enabling commissions or any monetary, transfer, redemption or conversion feature.
- Mining/referral credits are off-chain game units. The proposed 10B total and 3B game allocation are not a launched blockchain token or a promise of price/listing.
- Telegram account identity cannot prove one natural person or one physical device without an additional factor. Fingerprint/biometric checks have been removed by product decision.
- Staging and Production audit schemas must both accept the new Telegram account event codes. Only Staging is changed by the current migration.
- Actual Telegram login and human gameplay have not been proven by automated fake-initData tests.

