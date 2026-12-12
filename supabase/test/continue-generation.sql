-- Incluye la verificación previa de 0001–0005 antes de aplicar 0006.
\ir autonomous-generation.sql
create temp table closed_before as select to_jsonb(c) as data from public.courses c where status in ('ready','partial','failed');
\ir ../migrations/0006_continue_after_lesson_failure.sql
select pg_temp.check((select bool_and(to_jsonb(c)=b.data) from public.courses c join closed_before b on c.id=(b.data->>'id')::uuid), 'Migración conserva cursos históricos');
select pg_temp.check((select count(*)=0 from public.reopen_rejected_courses('local-')), 'No reabre históricos cerrados');
select pg_temp.check(not has_function_privilege('authenticated','public.fail_lesson(uuid,text)','execute'), 'Fallo solo servidor');
select pg_temp.check(not has_function_privilege('anon','public.publish_lesson(uuid,jsonb,jsonb,jsonb,jsonb)','execute'), 'Publicación solo servidor');
insert into public.courses(id,user_id,topic) values
 ('20000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000001','Continuar'),
 ('20000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','Fusionar');
set role service_role;
select public.save_course_plan_with_evidence(id,jsonb_build_object('title','T','summary','S','units',
 (select jsonb_agg(jsonb_build_object('title','Unidad '||i,'objective','Objetivo '||i)) from generate_series(1,6) i)),null)
 from public.courses where topic in ('Continuar','Fusionar');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Continuar',1)), 'Publica primera');
select pg_temp.check(pg_temp.rejects(format('select pg_temp.publish(%L)',pg_temp.unit('Continuar',3))), 'Segunda pendiente bloquea tercera');
select pg_temp.check(public.fail_lesson(pg_temp.unit('Continuar',2),'Falta evidencia del objetivo 2'), 'Registra fallo de segunda');
select pg_temp.check(not public.fail_lesson(pg_temp.unit('Continuar',2),'No reemplazar motivo'), 'Fallo idempotente');
select pg_temp.check((select status='queued' from public.units where id=pg_temp.unit('Continuar',3)), 'No falla tercera');
select pg_temp.check((select status='queued' from public.courses where topic='Continuar'), 'No cierra curso al fallar unidad');
select pg_temp.check(pg_temp.rejects(format('select pg_temp.publish(%L)',pg_temp.unit('Continuar',4))), 'Tercera pendiente bloquea cuarta');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Continuar',3)), 'Tercera se publica tras fallo de segunda');
select pg_temp.publish(pg_temp.unit('Continuar',i)) from generate_series(4,6) i;
select pg_temp.check((select count(*)=5 from public.units where course_id='20000000-0000-4000-8000-000000000007' and status='ready'), 'Cinco aprobadas');
select pg_temp.check((select error='Falta evidencia del objetivo 2' and objectives=array['Objetivo 2'] from public.units where id=pg_temp.unit('Continuar',2)), 'Motivo y objetivo faltante intactos');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Fusionar',1)), 'Primera antes de fusionar');
select pg_temp.check(pg_temp.publish(pg_temp.unit('Fusionar',2),jsonb_build_object('absorbedUnitId',pg_temp.unit('Fusionar',3),'title','Combinada','objective','Ambos')), 'Publicación y fusión');
select pg_temp.check((select lesson_count=5 and cardinality(plan_objectives)=6 from public.courses where topic='Fusionar'), 'Estimación original seis, total actual cinco');
select pg_temp.check((select objectives=array['Objetivo 2','Objetivo 3'] from public.units where id=pg_temp.unit('Fusionar',2)), 'Ambos objetivos cubiertos');
select pg_temp.check(not public.fail_lesson(pg_temp.unit('Nuevo',3),'Cambiar histórico'), 'No modifica curso cerrado');
reset role;
