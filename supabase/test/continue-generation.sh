#!/usr/bin/env bash
# nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/continue-generation.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
dir=$(mktemp -d /tmp/deskathon-continue-db.XXXXXX)
initdb -D "$dir/data" -A trust --no-locale -E UTF8 >/dev/null
trap 'pg_ctl -D "$dir/data" -m immediate stop >/dev/null' EXIT
pg_ctl -D "$dir/data" -l "$dir/server.log" -o "-k $dir -p 55441 -c listen_addresses=''" -w start >/dev/null
psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -p 55441 -d postgres \
  -f supabase/test/continue-generation.sql >"$dir/assertions.log"
echo "OK: 0001–0006, publicación tras fallo, bloqueo de pendientes, fallo idempotente, fusión atómica e históricos estables. Informes: $dir"
