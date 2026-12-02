# NEXUS AI Security Policy

## Supported versions

Security fixes are prepared against the latest maintained version on the default branch. Older deployments may not receive security fixes.

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities in public issues, pull requests, discussions, screenshots, or social posts.

1. If GitHub's **Private vulnerability reporting** feature is enabled for this repository, use the repository's **Security** tab to submit a private report.
2. If private vulnerability reporting is not available, contact the repository owner through a private GitHub channel and request a secure disclosure route. Do not publish exploit details while waiting for a private route.

Include only the minimum information needed to reproduce and assess the issue. Redact personal data, access tokens, API keys, session cookies, database URLs containing credentials, and other secrets. Never attach live credentials or real user data.

## Scope and safe testing

- Test only systems and accounts you own or have explicit permission to assess.
- Do not access, modify, delete, or exfiltrate other users' data.
- Do not perform denial-of-service, spam, phishing, social engineering, or destructive testing.
- Do not test production payment, wallet, or trading flows with real funds.
- Use isolated test environments and synthetic data wherever possible.

## Response expectations

The project maintainers will review reports as resources allow. A report is not a guarantee of a particular response time, bounty, or reward. Please allow time for triage and remediation before any coordinated public disclosure.

## Secrets accidentally exposed

If a credential is exposed, revoke or rotate it immediately at the issuing provider. Removing it from Git history alone does not invalidate the credential. Do not paste the credential into a report or chat.
