# NEXUS Code Change Email Report

Subject format:

`[NEXUS] <PASS|FAIL|DEPLOYED|ROLLED BACK> — <change title> — <PR or release ID>`

## Required report

**Change ID:**  
**Date/time (UTC):**  
**Repository and branch:**  
**Pull request / commit:**  
**Risk tier:** Low / Medium / High

### Before — what existed previously

Describe the previous behavior or implementation. Include the affected page, function, database object, or workflow.

### After — what changed

Describe the new behavior. Link the exact files and pull-request diff.

### Why this change was made

Describe the bug, security issue, performance issue, or feature gap that motivated the change.

### Expected effect

Explain the expected user-visible and backend effects. Separate verified outcomes from estimates.

### Tests and evidence

- Static checks:
- Unit/integration tests:
- Security checks:
- Staging result:
- Failed or skipped checks:

### Deployment status

State one of: Not deployed / Staging deployed / Production deployed / Deployment failed / Rolled back.

Do not describe a GitHub merge as a production deployment.

### Risk and rollback

Explain possible side effects, rollback commit or release reference, and whether rollback was tested.

### Owner action required

State exactly what, if anything, the owner needs to approve or configure.

## Email delivery implementation

The initial GitHub workflow uses the Resend HTTP API when all three repository settings are configured:

- Secret: `RESEND_API_KEY`
- Variable: `NEXUS_REPORT_TO`
- Variable: `NEXUS_REPORT_FROM`

The report recipient must be an email address the owner controls. The sender must be a Resend-verified sender/domain for normal delivery. A Resend test sender may have recipient restrictions. Never put the API key in source code or a workflow variable.
