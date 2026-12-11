-- Remove obsolete biometric/device-binding audit event codes.
-- NOVARA now uses Telegram account identity only; no fingerprint/device identity.
begin;

alter table public.novara_security_events
  drop constraint if exists novara_security_events_event_code_check;

alter table public.novara_security_events
  add constraint novara_security_events_event_code_check
  check (event_code = any (array[
    'daily_limit_reached',
    'turnstile_verification_rejected',
    'telegram_account_bound',
    'telegram_account_binding_rejected'
  ]::text[]));

commit;
