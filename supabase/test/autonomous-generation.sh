#!/usr/bin/env bash
# nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/autonomous-generation.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
dir=$(mktemp -d /tmp/deskathon-autonomous-db.XXXXXX)
initdb -D "$dir/data" -A trust --no-locale -E UTF8 >/dev/null
trap 'pg_ctl -D "$dir/data" -m immediate stop >/dev/null' EXIT
pg_ctl -D "$dir/data" -l "$dir/server.log" -o "-k $dir -p 55440 -c listen_addresses=''" -w start >/dev/null
psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -p 55440 -d postgres \
  -f supabase/test/autonomous-generation.sql >"$dir/assertions.log"
echo "OK: migración, publicación, orden, fusión atómica, rollback, cierre, reapertura y permisos. Informes: $dir"
