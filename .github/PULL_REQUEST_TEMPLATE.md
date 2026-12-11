## NOVARA change review

### Product-scope check
- [ ] Change is only for the Telegram Mini Game, server-side points, or security-only review.
- [ ] No markets, trading, airdrops, game discovery, third-party game automation, wallets, token or payout code.

### Security
- [ ] Telegram initData is verified server-side.
- [ ] Telegram initData is verified server-side before session creation.
- [ ] No biometric API, fingerprint requirement, or client-supplied device identity remains.
- [ ] Points remain server-authoritative, idempotent and rate-limited.
- [ ] RLS and least-privilege RPC grants are preserved.
- [ ] No raw biometrics, private keys, service secrets or user tokens were added.

### Tests and release
- [ ] Unit and policy tests pass.
- [ ] No production database change or deploy is performed by this PR.
- [ ] Rollback plan and risks are documented.
