-- Permanently remove NOVARA Ludo tables and its legacy wallet adjustment reader.
-- The retirement migration already disabled gameplay. Staging audit found both
-- historical tables empty and no non-Ludo function depends on them.
-- Keep Supabase migration-history rows as provenance; remove only game objects.
begin;

drop function if exists public.novara_ludo_wallet_adjustment(bigint);
drop table if exists public.novara_ludo_wallet_ledger;
drop table if exists public.novara_ludo_matches;

notify pgrst, 'reload schema';
commit;
