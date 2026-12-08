-- Allow server-side Cloudflare Turnstile failures to be recorded in the audit database.
-- Apply to NOVARA-STAGING and NOVARA-AUDIT-PRODUCTION.
begin;

alter table public.novara_security_events
  drop constraint if exists novara_security_events_event_code_check;

alter table public.novara_security_events
  add constraint novara_security_events_event_code_check
  check (event_code = any (array[
    'device_bound',
    'biometric_type_rejected',
    'device_binding_rejected',
    'daily_limit_reached',
    'turnstile_verification_rejected'
  ]::text[]));

commit;
