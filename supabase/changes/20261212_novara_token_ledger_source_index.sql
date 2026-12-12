-- Cover the source account foreign key for referral/mining ledger lookups.
create index if not exists novara_token_ledger_source_user_idx
  on public.novara_token_ledger (source_telegram_user_id);