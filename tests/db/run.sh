#!/usr/bin/env bash
# Tests supabase/schema.sql (tables, Row Level Security, get_share) on a throwaway local Postgres.
# Needs PostgreSQL 14+ installed locally (initdb, pg_ctl, psql). Usage: tests/db/run.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
BIN="${PG_BIN:-${BIN:-$(dirname "$(command -v initdb)")}}"
WORK="$(mktemp -d)"
PORT="${PG_TEST_PORT:-55432}"
RUN=()
# Postgres refuses to run as root: use the postgres system user when we are root.
if [ "$(id -u)" = 0 ]; then chown -R postgres "$WORK"; RUN=(runuser -u postgres --); fi
cleanup() { "${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
"${RUN[@]}" "$BIN/initdb" -D "$WORK/data" -U postgres --auth=trust >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" start >/dev/null
PSQL=("${RUN[@]}" "$BIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -f "$ROOT/tests/db/supabase-emulation.sql"
"${PSQL[@]}" -f "$ROOT/supabase/schema.sql"
# Running the schema a second time must work too (it is safe to re-run).
"${PSQL[@]}" -f "$ROOT/supabase/schema.sql"
"${PSQL[@]}" -f "$ROOT/tests/db/rls.test.sql"
