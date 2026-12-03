# Supabase security remediation review plan

**Prepared:** 2026-12-03  
**Status:** Proposal only — no production settings, grants, policies, functions or data changed.  
**Project:** NEXUS AI linked Supabase project.

## Verified findings

The 2026-12-03 read-only Supabase advisor/catalog review reported:

1. `public.handle_new_user()` is a `SECURITY DEFINER` function callable by anon/authenticated and is attached to a user trigger.
2. `public.rls_auto_enable()` is a `SECURITY DEFINER` function callable by anon/authenticated and is an event-trigger function.
3. Leaked-password protection is disabled.
4. 36 RLS initialization-plan performance warnings were reported.
5. The catalog inventory contained 66 public base tables, all with RLS enabled, 5 public views, 12 public functions and 81 public policies.

These are advisor findings, not proof that either function can be exploited. Function trigger/event-trigger dependencies and intended privilege boundaries must be inspected before changing grants.

## Safe remediation sequence

### A. Inventory and dependency verification (read-only)

- Retrieve the exact deployed definitions and owners of both functions.
- Enumerate triggers, event triggers, dependent objects, grants, default privileges and function search paths.
- Confirm whether either function is intended to be invoked directly by clients; distinguish direct RPC exposure from trigger-only execution.
- Review every relevant RLS policy and view security mode before proposing privilege changes.
- Record current Auth password/security configuration and project-level compatibility constraints.
- Capture a schema-only, access-controlled baseline and reconcile it with the migration manifest before preparing any DDL.

**Gate:** Do not revoke EXECUTE, change function ownership, alter SECURITY DEFINER/INVOKER mode, or rewrite either function until the dependency map and expected application behavior are documented and tested.

### B. Function privilege hardening proposal

- For `handle_new_user()`, verify the auth trigger is the only intended caller. If direct client execution is unnecessary, prepare a least-privilege grant proposal that preserves the trigger's required execution path.
- For `rls_auto_enable()`, verify the event-trigger lifecycle and whether the function is intended to be callable only by database administration. Do not remove or disable the event trigger as a shortcut.
- Check each SECURITY DEFINER function for a fixed safe `search_path`, schema-qualified object references, minimal owner privileges and safe handling of caller-controlled input.
- Test the proposed grants and function behavior in an isolated database before any production change.

### C. Authentication hardening proposal

- Review the current Supabase Auth configuration and official project-supported options for leaked-password protection.
- Document the required plan/availability constraints, user impact and rollout communications.
- Enable only after confirming support, compatibility and an owner-approved rollout window.

### D. RLS performance review

- For each of the 36 warnings, inspect the exact policy expression and query plan.
- Consider stable scalar subqueries for session functions, appropriate indexes and consolidation of duplicate permissive policies only where semantics remain identical.
- Compare query plans and policy behavior before/after using representative authenticated and anonymous roles.
- Do not bulk-edit policies based only on warning counts.

## Verification and rollback requirements

- Preserve a read-only baseline of grants, function definitions, triggers, policies and Auth settings.
- Build and test proposed changes in an isolated environment; include positive and negative authorization tests.
- Require all application tests and Supabase security checks to pass.
- Produce a separate draft PR with exact SQL, risk analysis, expected impact and rollback SQL.
- Obtain explicit owner approval before applying any production DDL, grants, policy changes or Auth setting changes.
- After an approved rollout, re-run advisors and application smoke tests; compare results with the baseline.

## Current operational boundary

No SQL, migration repair, schema reset, `db push`, function ACL change, RLS policy change or Auth setting change was performed for this plan. The paper-trading runner remains deployed but unscheduled; this plan does not activate it or enable any trading automation.


## Follow-up live inspection (read-only, 2026-12-03)

The live definitions and dependencies were inspected using catalog SELECTs; no DDL or privilege changes were made.

### `public.handle_new_user()`

- Return type: `trigger`; owner: `postgres`; `SECURITY DEFINER`.
- Function-local search path: `public`.
- It inserts a profile row from the new Auth user record and returns `NEW`.
- One enabled trigger was found: `auth.users.on_auth_user_created`.
- ACL includes `EXECUTE` for `PUBLIC`, `anon`, `authenticated`, `service_role` and `postgres`.
- It reads `raw_user_meta_data->>'name'` only to populate a display name; this is not used as an authorization decision in the inspected function.

### `public.rls_auto_enable()`

- Return type: `event_trigger`; owner: `postgres`; `SECURITY DEFINER`.
- Function-local search path: `pg_catalog`.
- One enabled event trigger was found: `ensure_rls`, event `ddl_command_end`, limited to `CREATE TABLE`, `CREATE TABLE AS`, and `SELECT INTO`.
- It enables RLS on newly created tables in `public`; it does not create policies.
- ACL includes `EXECUTE` for `PUBLIC`, `anon`, `authenticated`, `service_role` and `postgres`.

### Interpretation and next safe step

Supabase advisors flag both functions because their ACLs include client roles. However, their PostgreSQL return types are special trigger/event-trigger types, and their intended execution paths are the attached Auth trigger and DDL event trigger. The generic advisor text alone does not establish that either function can be successfully invoked through PostgREST RPC, nor does the catalog result establish an exploitable path.

Before any ACL change, validate actual Data API behavior safely (without invoking DDL or creating users), inspect the PostgREST exposure behavior for trigger-returning functions, and test the exact proposed grants in a disposable/isolated database. Preserve both trigger attachments. Do not call either function manually, and do not disable or remove `ensure_rls` or `on_auth_user_created`.

The current ACL includes the implicit `PUBLIC` execute grant (shown as `=X`) as well as explicit client-role grants. Any eventual least-privilege proposal must account for inherited PUBLIC privileges, not merely revoke from `anon` and `authenticated`.

## Official reference notes

- Supabase Advisors explains these checks are deterministic lint findings and may require checking intended schema/access behavior before remediation: https://supabase.com/docs/guides/observability/advisors
- Supabase password security documents that leaked-password protection is available on Pro plan and above: https://supabase.com/docs/guides/auth/password-security
- Supabase RLS performance guidance recommends evaluating each policy and using scalar subqueries for stable auth functions where semantically valid: https://supabase.com/kb/troubleshooting/rls-performance-and-best-practices-Z5Jjwv

The live Auth plan/feature entitlement has not been confirmed. Do not claim leaked-password protection can be enabled until plan availability is checked.
