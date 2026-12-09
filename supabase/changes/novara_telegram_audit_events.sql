-- NOVARA Telegram-only authentication audit event compatibility.
-- Apply to NOVARA STAGING first. Apply to Production audit DB only after release approval.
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
    'turnstile_verification_rejected',
    'telegram_account_bound',
    'telegram_account_binding_rejected'
  ]::text[]));

comment on column public.novara_device_bindings.biometric_token_hash is
  'Legacy compatibility field. Stores a one-way server-derived Telegram account binding digest; it is not biometric data.';

commit;
