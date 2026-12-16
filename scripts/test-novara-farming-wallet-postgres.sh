#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must point to the disposable PostgreSQL instance}"

psql --no-psqlrc --set ON_ERROR_STOP=1 "$DATABASE_URL" \
  --file tests/sql/novara-farming-wallet-baseline.sql
psql --no-psqlrc --set ON_ERROR_STOP=1 "$DATABASE_URL" \
  --file supabase/changes/20261213_novara_farming_token_economy.sql
psql --no-psqlrc --set ON_ERROR_STOP=1 "$DATABASE_URL" \
  --file tests/sql/novara-farming-wallet-contract.sql

echo "NOVARA Farming shared-wallet migration contract passed on disposable PostgreSQL."
