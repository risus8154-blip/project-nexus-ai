#!/usr/bin/env bash
set -euo pipefail
DATABASE_URL="${DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/postgres}"
psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --file tests/sql/retired-multiplayer-cleanup.sql
