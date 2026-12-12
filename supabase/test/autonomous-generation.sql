-- Se ejecuta en PostgreSQL local desechable; nunca contra el proyecto de Supabase.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create role anon;
create role authenticated;
create role service_role bypassrls;
-- Como en Supabase: las tablas nuevas nacen con privilegios para todos los roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
\ir ../migrations/0001_init.sql
\ir ../migrations/0002_courses_solo_servidor.sql
\ir ../migrations/0003_adaptive_course_outline.sql

create function pg_temp.check(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', message; end if; end $$;
create function pg_temp.rejects(statement text) returns boolean language plpgsql as $$
begin execute statement; return false; exception when others then return true; end $$;

-- Curso anterior, cerrado con una lección rechazada y otra fallida, entre aprobadas.
insert into auth.users values ('10000000-0000-4000-8000-000000000001');
insert into public.courses (id, user_id, topic, title, summary, status, workflow_run_id, lesson_count) values
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Anterior', 'T', 'S', 'partial', 'local-aa-1', 4),
 ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Otra máquina', 'T', 'S', 'partial', 'local-bb-1', 1),
 ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Nuevo', null, null, 'queued', 'local-aa-2', null),
 ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Sin evidencia', null, null, 'queued', 'local-aa-3', null);
insert into public.units (id, course_id, position, title, objective, status, lesson_markdown) values
 ('31000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1, 'A1', 'O1', 'ready', 'Aprobada 1'),
 ('31000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 2, 'A2', 'O2', 'needs_review', 'Rechazada'),
 ('31000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 3, 'A3', 'O3', 'ready', 'Aprobada 3'),
 ('31000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 4, 'A4', 'O4', 'failed', null),
 ('32000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 1, 'B1', 'O1', 'needs_review', 'Rechazada');

\ir ../migrations/0004_autonomous_generation.sql

select pg_temp.check((select plan_objectives = array['O1','O2','O3','O4'] from public.courses where topic = 'Anterior'), 'Objetivos del plan anterior');
select pg_temp.check((select bool_and(objectives = array[objective]) from public.units), 'Cada unidad anterior cubre su objetivo');
select pg_temp.check((select plan_objectives is null from public.courses where topic = 'Nuevo'), 'Sin índice no hay objetivos');

-- Permisos: el borrador trae las respuestas del quiz.
select pg_temp.check(not has_table_privilege('authenticated', 'public.unit_drafts', 'select'), 'El navegador no lee borradores');
select pg_temp.check(not has_table_privilege('anon', 'public.unit_drafts', 'select'), 'anon no lee borradores');
select pg_temp.check((select relrowsecurity from pg_class where oid = 'public.unit_drafts'::regclass), 'RLS activo');
select pg_temp.check(bool_and(not has_function_privilege(r, f, 'execute')), 'Solo el servidor ejecuta ' || string_agg(f, ', '))
from unnest(array['anon','authenticated']) r, unnest(array['public.publish_lesson(uuid,jsonb,jsonb,jsonb,jsonb)',
  'public.close_course(uuid,uuid,text)', 'public.reopen_rejected_courses(text)', 'public.save_course_plan(uuid,jsonb)']) f;

create temp table input as select
 '{"lessonMarkdown":"Texto [S1]","exampleMarkdown":"Ejemplo","exercise":{"prompt":"P","hints":["H"],"solution":"S"},
   "citations":[{"sourceRef":"S1","claim":"C","excerpt":"E"}],
   "questions":[{"prompt":"Q1","objective":"QO1","options":["no","sí","tal vez"],"correctOptionIndex":1,"explanation":"X1"},
                {"prompt":"Q2","objective":"QO2","options":["sí","no"],"correctOptionIndex":0,"explanation":"X2"}]}'::jsonb as lesson,
 '{"approved":true,"needsMoreEvidence":false,"missingEvidence":null,"corrections":[]}'::jsonb as review;
grant select on input to service_role;
create function pg_temp.sources() returns jsonb language sql as $$
 select jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ref', 'S1', 'title', 'F', 'url', 'https://example.org/' || gen_random_uuid(),
   'excerpts', jsonb_build_array('E', 'E2'), 'query', 'q', 'retrievedAt', '2026-12-11T10:00:00.000Z')) $$;
create function pg_temp.unit(p_topic text, p_position int) returns uuid language sql as $$
 select u.id from public.units u join public.courses c on c.id = u.course_id where c.topic = p_topic and u.position = p_position $$;
create function pg_temp.publish(p_unit uuid, p_merge jsonb default null) returns boolean language sql as $$
 select public.publish_lesson(p_unit, i.lesson, pg_temp.sources(), i.review, p_merge) from pg_temp.input i $$;

set role service_role;
select public.save_course_plan(id, jsonb_build_object('title', 'T', 'summary', 'S', 'units',
  (select jsonb_agg(jsonb_build_object('title', 'L' || i, 'objective', 'Objetivo ' || i)) from generate_series(1, 5) i)))
from public.courses where topic in ('Nuevo', 'Sin evidencia');
select pg_temp.check((select cardinality(plan_objectives) = 5 and plan_objectives[2] = 'Objetivo 2' from public.courses where topic = 'Nuevo'), 'Plan con objetivos');

-- Orden estricto y solo contenido aprobado.
select pg_temp.check(pg_temp.rejects(format('select pg_temp.publish(%L)', pg_temp.unit('Nuevo', 2))), 'La 2 no se publica antes que la 1');
select pg_temp.check(pg_temp.rejects(format('select public.publish_lesson(%L, lesson, pg_temp.sources(), ''{"approved":false}'') from pg_temp.input', pg_temp.unit('Nuevo', 1))), 'No se publica un rechazo');
insert into public.unit_drafts (unit_id, state) values (pg_temp.unit('Nuevo', 1), '{}');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Nuevo', 1)), 'Publica la lección 1');
select pg_temp.check(not pg_temp.publish(pg_temp.unit('Nuevo', 1)), 'Repetir no vuelve a publicar');
select pg_temp.check((select count(*) = 0 from public.unit_drafts), 'El borrador se borra al publicar');
select pg_temp.check((select array_agg(o.label order by q.position) = array['sí','sí'] from public.questions q
  join public.question_answers a on a.question_id = q.id join public.question_options o on o.id = a.correct_option_id
  where q.unit_id = pg_temp.unit('Nuevo', 1)), 'Respuestas correctas');
select pg_temp.check((select count(*) = 1 from public.citations c join public.sources s on s.id = c.source_id
  where c.unit_id = pg_temp.unit('Nuevo', 1) and s.excerpts = array['E','E2']), 'Fuentes y citas');

-- Fusión: 2 absorbe a 3; 4 y 5 conservan su ID y pasan a 3 y 4.
create temp table before_merge as select id, position, title from public.units where course_id = '20000000-0000-4000-8000-000000000003';
select pg_temp.check(pg_temp.rejects(format('select pg_temp.publish(%L, %L)', pg_temp.unit('Nuevo', 2),
  jsonb_build_object('absorbedUnitId', pg_temp.unit('Nuevo', 4), 'title', 'X', 'objective', 'X'))), 'Solo absorbe la siguiente');
select pg_temp.check((select count(*) = 0 from public.sources where unit_id = pg_temp.unit('Nuevo', 2)), 'El rechazo revierte el contenido');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Nuevo', 2),
  jsonb_build_object('absorbedUnitId', pg_temp.unit('Nuevo', 3), 'title', 'L2 · L3', 'objective', 'Ambos')), 'Publica la fusión');
select pg_temp.check((select array_agg(title order by position) = array['L1','L2 · L3','L4','L5'] and array_agg(position order by position) = array[1,2,3,4]::smallint[]
  from public.units where course_id = '20000000-0000-4000-8000-000000000003'), 'Índice compacto y sin la absorbida');
select pg_temp.check((select lesson_count = 4 and cardinality(plan_objectives) = 5 from public.courses where topic = 'Nuevo'), 'Total nuevo, plan intacto');
select pg_temp.check((select objectives = array['Objetivo 2','Objetivo 3'] and status = 'ready' from public.units where id = pg_temp.unit('Nuevo', 2)), 'Cubre ambos objetivos');
select pg_temp.check((select bool_and(u.id = b.id) from public.units u join before_merge b on b.title = u.title where u.title in ('L1','L4','L5') and u.course_id = '20000000-0000-4000-8000-000000000003'), 'El resto conserva su ID');

-- Cierre con progreso: conserva lo aprobado y no deja pendientes.
select pg_temp.check(public.close_course('20000000-0000-4000-8000-000000000003', pg_temp.unit('Nuevo', 1), 'x') is null, 'Una lección aprobada no cierra el curso');
select pg_temp.check(public.close_course('20000000-0000-4000-8000-000000000003', pg_temp.unit('Nuevo', 3), 'Falta Objetivo 4') = 'partial', 'Cierre parcial');
select pg_temp.check((select array_agg(status::text order by position) = array['ready','ready','failed','failed'] from public.units where course_id = '20000000-0000-4000-8000-000000000003'), 'Sin pendientes');
select pg_temp.check((select status = 'partial' and error = 'Falta Objetivo 4' from public.courses where topic = 'Nuevo'), 'Registra el motivo');
select pg_temp.check(not pg_temp.publish(pg_temp.unit('Nuevo', 3)), 'Un curso cerrado no se publica');
select pg_temp.check(public.close_course('20000000-0000-4000-8000-000000000004', pg_temp.unit('Sin evidencia', 1), 'Falta 1') = 'failed', 'Sin aprobadas, failed');
select pg_temp.check(public.close_course('20000000-0000-4000-8000-000000000004', pg_temp.unit('Sin evidencia', 1), 'x') is null, 'Cerrar es idempotente');

-- Reapertura de cursos anteriores, solo los de esta máquina y una vez.
select pg_temp.check((select array_agg(id) = array['20000000-0000-4000-8000-000000000001'::uuid] from public.reopen_rejected_courses('local-aa-') id), 'Reabre solo el propio');
select pg_temp.check((select array_agg(status::text order by position) = array['ready','queued','ready','queued'] from public.units where course_id = '20000000-0000-4000-8000-000000000001'), 'Conserva lo aprobado');
select pg_temp.check((select status = 'generating' from public.courses where topic = 'Anterior'), 'El curso vuelve a generarse');
select pg_temp.check((select count(*) = 0 from public.reopen_rejected_courses('local-aa-')), 'No se reabre dos veces');
select pg_temp.check((select status = 'needs_review' from public.units where title = 'B1'), 'No toca otra máquina');
select pg_temp.check(pg_temp.rejects(format('select pg_temp.publish(%L, %L)', pg_temp.unit('Anterior', 2),
  jsonb_build_object('absorbedUnitId', pg_temp.unit('Anterior', 3), 'title', 'X', 'objective', 'X'))), 'No absorbe una lección aprobada');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Anterior', 2)), 'Publica la lección retomada');
select pg_temp.check((select lesson_markdown = 'Aprobada 3' from public.units where id = pg_temp.unit('Anterior', 3)), 'La 3 sigue intacta');
reset role;

\ir ../migrations/0005_first_lesson_evidence.sql
select pg_temp.check(not has_table_privilege('authenticated','public.course_research','select'), 'Investigación solo servidor');
select pg_temp.check(not has_table_privilege('anon','public.course_research','select'), 'Investigación privada para anon');
select pg_temp.check((select relrowsecurity from pg_class where oid='public.course_research'::regclass), 'RLS de investigación');
select pg_temp.check(not has_function_privilege('authenticated','public.save_course_plan_with_evidence(uuid,jsonb,jsonb)','execute'), 'RPC solo servidor');
insert into public.courses(id,user_id,topic) values
 ('20000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','Evidencia inicial'),
 ('20000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','Rollback evidencia');
insert into public.course_research values ('20000000-0000-4000-8000-000000000005', jsonb_build_object('searchIds',jsonb_build_array('inicial'),'sources',pg_temp.sources()));
select public.save_course_plan_with_evidence('20000000-0000-4000-8000-000000000005',
 '{"title":"Inicial","summary":"S","units":[{"title":"Primera","objective":"O1"},{"title":"Segunda","objective":"O2"}]}',
 (select research from public.course_research where course_id='20000000-0000-4000-8000-000000000005'));
select pg_temp.check((select state->>'next'='draft' and state->'research'->'searchIds'='["inicial"]'::jsonb
 from public.unit_drafts where unit_id=pg_temp.unit('Evidencia inicial',1)), 'Primera salta búsqueda con checkpoint atómico');
select pg_temp.check((select count(*)=0 from public.course_research), 'Investigación consumida en transacción');
select pg_temp.check((select count(*)=0 from public.unit_drafts where unit_id=pg_temp.unit('Evidencia inicial',2)), 'No reutiliza evidencia para otras lecciones');
select public.save_course_plan_with_evidence('20000000-0000-4000-8000-000000000005',
 '{"title":"Reintento","summary":"S","units":[{"title":"Otra","objective":"O3"}]}',null);
select pg_temp.check((select title='Inicial' and lesson_count=2 from public.courses where topic='Evidencia inicial'), 'Reintento conserva plan y total');
select pg_temp.check((select state->>'next'='draft' from public.unit_drafts where unit_id=pg_temp.unit('Evidencia inicial',1)), 'Reintento conserva semilla');
select pg_temp.check(pg_temp.rejects($q$ select public.save_course_plan_with_evidence('20000000-0000-4000-8000-000000000006',
 '{"title":"T","summary":"S","units":[{"title":"Primera","objective":"O1"}]}','{"sources":[],"searchIds":[]}') $q$), 'Evidencia inválida aborta');
select pg_temp.check((select lesson_count is null from public.courses where topic='Rollback evidencia'), 'Rollback del total');
select pg_temp.check((select count(*)=0 from public.units where course_id='20000000-0000-4000-8000-000000000006'), 'Rollback del índice');
select public.save_course_plan_with_evidence('20000000-0000-4000-8000-000000000006',
 '{"title":"T","summary":"S","units":[{"title":"Primera","objective":"O1"}]}',null);
select pg_temp.check((select count(*)=0 from public.unit_drafts where unit_id=pg_temp.unit('Rollback evidencia',1)), 'Sin evidencia sigue búsqueda específica');
