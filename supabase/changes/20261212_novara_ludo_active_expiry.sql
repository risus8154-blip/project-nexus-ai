-- Active Ludo matches no longer use the matchmaking queue expiry timestamp.
alter table public.novara_ludo_matches
  alter column expires_at drop not null;
