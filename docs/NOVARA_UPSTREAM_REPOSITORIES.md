# NOVARA upstream repository register

These are reviewed reference candidates for NOVARA's narrow Telegram-game/security scope. The repository links are added for traceability; this commit does not clone, vendor, install or execute third-party code. Before adoption, pin a release/commit, review the exact license and dependency tree, run security checks and verify Cloudflare Worker compatibility.

| Repository | Intended use | License / status notes |
|---|---|---|
| https://github.com/Telegram-Mini-Apps/tma.js | TypeScript SDK, examples and typed Telegram Mini App helpers | MIT; community-maintained ecosystem project, not a Telegram-owned SDK |
| https://github.com/supabase/supabase-js | Official Supabase JavaScript client reference if a client wrapper is later needed | Official Supabase organization; prefer direct server-side Worker RPCs for this minimal build |
| https://github.com/MasterKale/SimpleWebAuthn | Optional WebAuthn/passkey server verification for account recovery or step-up | MIT; not a fingerprint-only guarantee because authenticators may use face/PIN |
| https://github.com/microsoft/playwright | Browser/UI end-to-end security regression tests | Verify the current release license and pin before adding as a dependency |
| https://github.com/promptfoo/promptfoo | Local/CI prompt-injection, tool-misuse and LLM security evaluations for the AI reviewer team | MIT; keep test fixtures synthetic and local; do not send production secrets or private user data to hosted services |
| https://github.com/OWASP/ASVS | Security verification checklist and release gate reference | ASVS 5.0.0 is CC BY-SA 4.0; use as a requirements reference, not a runtime dependency |
| https://github.com/gitleaks/gitleaks | Existing Git-history secret scanning reference | Project states it is feature-complete and future changes are security patches; retain as one scanner, not the only long-term control |

## Adoption policy

- Do not add CAPTCHA-bypass, anti-cheat-bypass, unofficial game automation, scraped credentials, or account farming repositories.
- Do not vendor unreviewed repositories into this project.
- Prefer official Telegram and Supabase documentation for platform behavior.
- Use Promptfoo only for isolated AI security tests with synthetic fixtures.
- Use Playwright for test automation only; it is not part of gameplay automation.
- Security scans must fail closed on critical findings; a scanner result is evidence to review, not an automatic user ban.
