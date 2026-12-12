#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
db_test_dir=$(mktemp -d /tmp/deskathon-outline-db.XXXXXX)
initdb -D "$db_test_dir/data" -A trust --no-locale >/dev/null
trap 'pg_ctl -D "$db_test_dir/data" -m immediate stop >/dev/null' EXIT
pg_ctl -D "$db_test_dir/data" -l "$db_test_dir/server.log" -o "-k $db_test_dir -p 55439 -c listen_addresses=''" -w start >/dev/null
psql_args=(-X -q -v ON_ERROR_STOP=1 -h "$db_test_dir" -p 55439 -d postgres)
psql "${psql_args[@]}" -f supabase/test/adaptive-course-outline.sql >"$db_test_dir/assertions.log"

# El segundo escritor debe esperar al primero y conservar su índice completo.
psql "${psql_args[@]}" >"$db_test_dir/first-writer.log" <<'SQL' &
begin;
select public.save_course_plan('20000000-0000-4000-8000-000000000005', '{"title":"Ganador","summary":"Primero","units":[{"title":"Única","objective":"Conservar"}]}');
\echo LOCKED
select pg_sleep(1);
commit;
SQL
first_writer=$!
for attempt in {1..100}; do
  if rg -q LOCKED "$db_test_dir/first-writer.log"; then break; fi
  sleep 0.05
done
rg -q LOCKED "$db_test_dir/first-writer.log"
psql "${psql_args[@]}" -c "select public.save_course_plan('20000000-0000-4000-8000-000000000005', '{\"title\":\"Perdedor\",\"summary\":\"Segundo\",\"units\":[{\"title\":\"Otra\",\"objective\":\"Cambiar\"},{\"title\":\"Extra\",\"objective\":\"Mezclar\"}]}');" >/dev/null
wait "$first_writer"
test "$(psql "${psql_args[@]}" -At -c "select title || ':' || lesson_count || ':' || (select count(*) from public.units where course_id=c.id) from public.courses c where topic='Concurrencia'")" = "Ganador:1:1"
echo "OK: migración, rollback, índices de 1/6 unidades, permisos, datos anteriores y escritores concurrentes. Informes: $db_test_dir"
