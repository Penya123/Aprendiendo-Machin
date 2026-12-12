-- Se ejecuta en PostgreSQL local desechable; nunca contra el proyecto de Supabase.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create role anon;
create role authenticated;
create role service_role bypassrls;
\ir ../migrations/0001_init.sql
\ir ../migrations/0002_courses_solo_servidor.sql

create function pg_temp.check(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', message; end if; end $$;

insert into auth.users values ('10000000-0000-4000-8000-000000000001');
insert into public.courses (id, user_id, topic, title, summary, status) values
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Anterior', 'Índice anterior', 'No cambiar', 'ready'),
 ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Puntual', null, null, 'queued'),
 ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Materia amplia', null, null, 'queued'),
 ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Atomicidad', null, null, 'queued'),
 ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Concurrencia', null, null, 'queued');
insert into public.units (id, course_id, position, title, objective, status, lesson_markdown) values
 ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1, 'Lección previa', 'Conservar', 'ready', 'Contenido aprobado');
insert into public.questions (id, unit_id, position, prompt, objective) values
 ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 1, 'Pregunta previa', 'Objetivo previo');
insert into public.question_options (id, question_id, position, label) values
 ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 1, 'Opción previa');
insert into public.quiz_attempts (id, user_id, unit_id, question_id, selected_option_id, is_correct, failed_objective) values
 ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', false, 'Objetivo previo');
insert into public.reinforcements (user_id, course_id, unit_id, attempt_id, objective, status, content_markdown) values
 ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001', 'Objetivo previo', 'ready', 'Refuerzo aprobado');
create temp table preserved as select
 (select jsonb_agg(to_jsonb(u)) from public.units u) as units,
 (select jsonb_agg(to_jsonb(a)) from public.quiz_attempts a) as attempts,
 (select jsonb_agg(to_jsonb(r)) from public.reinforcements r) as reinforcements;

\ir ../migrations/0003_adaptive_course_outline.sql

select pg_temp.check((select lesson_count = 1 and title = 'Índice anterior' from public.courses where topic = 'Anterior'), 'El curso previo conserva su índice y total real');
select pg_temp.check((select lesson_count is null from public.courses where topic = 'Puntual'), 'No prometer una cantidad antes del índice');
select pg_temp.check(not has_function_privilege('authenticated', 'public.save_course_plan(uuid,jsonb)', 'execute'), 'El navegador no debe guardar índices');
select pg_temp.check(not has_function_privilege('anon', 'public.save_course_plan(uuid,jsonb)', 'execute'), 'anon no debe guardar índices');

set role service_role;
select public.save_course_plan('20000000-0000-4000-8000-000000000002',
 '{"title":"Operador de dirección","summary":"Puntual","units":[{"title":"Obtener una dirección","objective":"Usar &x."}]}');
select public.save_course_plan('20000000-0000-4000-8000-000000000003',
 jsonb_build_object('title','Probabilidad y estadística','summary','Amplio','units',
   (select jsonb_agg(jsonb_build_object('title','Concepto ' || i,'objective','Aplicar regla ' || i)) from generate_series(1,6) i)));
reset role;
select pg_temp.check((select lesson_count = 1 from public.courses where topic = 'Puntual'), 'Guardar una unidad');
select pg_temp.check((select lesson_count = 6 from public.courses where topic = 'Materia amplia'), 'Guardar seis unidades');

-- Un reintento trae otro índice y más unidades: no altera ningún dato del anterior.
create temp table first_index as select jsonb_agg(to_jsonb(u) order by position) as snapshot from public.units u where course_id = '20000000-0000-4000-8000-000000000002';
select public.save_course_plan('20000000-0000-4000-8000-000000000002',
 '{"title":"No mezclar","summary":"Otro plan","units":[{"title":"Otra","objective":"Cambiar"},{"title":"Extra","objective":"Añadir"}]}');
select pg_temp.check((select snapshot = (select jsonb_agg(to_jsonb(u) order by position) from public.units u where course_id = '20000000-0000-4000-8000-000000000002') from first_index), 'El reintento conserva todas las filas y sus IDs');
select pg_temp.check((select title = 'Operador de dirección' and lesson_count = 1 from public.courses where topic = 'Puntual'), 'El reintento no mezcla título y total');

-- Falla después de insertar las unidades: la transacción debe revertirlas también.
create function pg_temp.fail_update() returns trigger language plpgsql as $$
begin if new.topic = 'Atomicidad' then raise exception 'Fallo de persistencia simulado'; end if; return new; end $$;
create trigger fail_update before update on public.courses for each row execute function pg_temp.fail_update();
do $$ declare rejected boolean := false; begin
 begin
  perform public.save_course_plan('20000000-0000-4000-8000-000000000004',
   '{"title":"Rollback","summary":"Todo o nada","units":[{"title":"Unidad","objective":"Comprobar"}]}');
 exception when others then rejected := true; end;
 if not rejected then raise exception 'Debió fallar la escritura'; end if;
end $$;
drop trigger fail_update on public.courses;
select pg_temp.check(not exists (select 1 from public.units where course_id = '20000000-0000-4000-8000-000000000004'), 'No queda un índice parcial');
select pg_temp.check((select title is null and lesson_count is null from public.courses where topic = 'Atomicidad'), 'Tampoco quedan metadatos parciales');

select pg_temp.check((select units = (select jsonb_agg(to_jsonb(u)) from public.units u where course_id = '20000000-0000-4000-8000-000000000001') from preserved), 'Conservar contenido y IDs previos');
select pg_temp.check((select attempts = (select jsonb_agg(to_jsonb(a)) from public.quiz_attempts a) from preserved), 'Conservar intentos');
select pg_temp.check((select reinforcements = (select jsonb_agg(to_jsonb(r)) from public.reinforcements r) from preserved), 'Conservar refuerzos');
select pg_temp.check(not exists (
 select 1 from public.courses c where c.lesson_count is distinct from
 (select nullif(count(*),0)::smallint from public.units u where u.course_id=c.id)
), 'Todos los totales coinciden con el índice');
