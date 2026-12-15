#!/usr/bin/env bash
# 크루 보안 규칙을 로컬 Postgres(16+)로 시험한다: bash supabase/tests/run_local.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
work="$(mktemp -d)"
trap '"$bin/pg_ctl" -D "$work/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
run() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$work"; su postgres -c "$*"; else bash -c "$*"; fi; }
run "'$bin/initdb' -D '$work/data' -A trust -U postgres >/dev/null"
run "'$bin/pg_ctl' -D '$work/data' -o '-k $work -p 54329 -c listen_addresses=' -l '$work/log' start >/dev/null"
psql_() { run "psql -h '$work' -p 54329 -U postgres -d postgres -X -v ON_ERROR_STOP=1 $*"; }
cp "$here/local_stub.sql" "$here/crew_rls_test.sql" "$here/../migrations/"*.sql "$work/"
chmod a+r "$work"/*.sql
psql_ -q -f "'$work/local_stub.sql'"
for f in "$work"/2*.sql; do psql_ -q -f "'$f'"; done
psql_ -o /dev/null -f "'$work/crew_rls_test.sql'" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //'
