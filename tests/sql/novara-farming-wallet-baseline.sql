create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create table public.novara_players (
  telegram_user_id bigint primary key
);

create table public.novara_token_ledger (
  id bigint generated always as identity primary key,
  beneficiary_user_id bigint not null,
  amount numeric not null
);
