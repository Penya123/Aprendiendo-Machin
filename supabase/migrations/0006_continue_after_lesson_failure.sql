-- Continuar después de un fallo: ready y failed son terminales; lo pendiente bloquea el orden.
-- No reabre ni modifica cursos históricos cerrados. Aplicar después de 0005.
create or replace function public.publish_lesson(
  p_unit_id uuid, p_lesson jsonb, p_sources jsonb, p_review jsonb, p_merge jsonb default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_course_id uuid;
  v_course_status public.course_status;
  v_unit public.units;
  v_absorbed public.units;
  v_question jsonb;
  v_position bigint;
  v_question_id uuid;
begin
  select course_id into v_course_id from public.units where id = p_unit_id;
  if not found then raise exception 'La lección no existe'; end if;
  select status into v_course_status from public.courses where id = v_course_id for update;
  select * into v_unit from public.units where id = p_unit_id for update;
  if not found then raise exception 'La lección no existe'; end if;
  if v_unit.status in ('ready', 'failed') or v_course_status not in ('queued', 'generating') then return false; end if;
  if (p_review -> 'approved') is distinct from 'true'::jsonb then
    raise exception 'Solo se publican lecciones aprobadas';
  end if;
  if exists (
    select 1 from public.units
    where course_id = v_course_id and position < v_unit.position and status not in ('ready', 'failed')
  ) then raise exception 'Hay una lección anterior pendiente'; end if;

  -- Restos de un contenido anterior que no se aprobó.
  delete from public.sources where unit_id = p_unit_id;   -- borra también las citas
  delete from public.questions where unit_id = p_unit_id; -- y opciones y respuestas

  insert into public.sources (id, unit_id, ref, title, url, excerpts, query, retrieved_at)
    select (s ->> 'id')::uuid, p_unit_id, s ->> 'ref', s ->> 'title', s ->> 'url',
      array(select jsonb_array_elements_text(s -> 'excerpts')), s ->> 'query', (s ->> 'retrievedAt')::timestamptz
    from jsonb_array_elements(p_sources) s;
  insert into public.citations (unit_id, source_id, claim, excerpt)
    select p_unit_id, s.id, c ->> 'claim', c ->> 'excerpt'
    from jsonb_array_elements(p_lesson -> 'citations') c
    join public.sources s on s.unit_id = p_unit_id and s.ref = c ->> 'sourceRef';

  for v_question, v_position in
    select q, n from jsonb_array_elements(p_lesson -> 'questions') with ordinality as entry(q, n)
  loop
    insert into public.questions (unit_id, position, prompt, objective)
      values (p_unit_id, v_position, v_question ->> 'prompt', v_question ->> 'objective')
      returning id into v_question_id;
    insert into public.question_options (question_id, position, label)
      select v_question_id, n, label
      from jsonb_array_elements_text(v_question -> 'options') with ordinality as entry(label, n);
    insert into public.question_answers (question_id, correct_option_id, explanation)
      values (v_question_id,
        (select id from public.question_options where question_id = v_question_id
          and position = (v_question ->> 'correctOptionIndex')::int + 1),
        v_question ->> 'explanation');
  end loop;

  if p_merge is not null then
    select * into v_absorbed from public.units where id = (p_merge ->> 'absorbedUnitId')::uuid for update;
    if not found or v_absorbed.course_id <> v_course_id or v_absorbed.position <> v_unit.position + 1
       or v_absorbed.status <> 'queued' then
      raise exception 'Solo se puede fusionar con la siguiente lección pendiente';
    end if;
    delete from public.units where id = v_absorbed.id;
    -- En dos pasos: unique (course_id, position) se comprueba fila por fila.
    update public.units set position = position + 1000
      where course_id = v_course_id and position > v_absorbed.position;
    update public.units set position = position - 1001
      where course_id = v_course_id and position > 1000;
    update public.units set title = p_merge ->> 'title', objective = p_merge ->> 'objective',
      objectives = v_unit.objectives || v_absorbed.objectives
      where id = p_unit_id;
    update public.courses
      set lesson_count = (select count(*) from public.units where course_id = v_course_id)
      where id = v_course_id;
  end if;

  update public.units set status = 'ready', lesson_markdown = p_lesson ->> 'lessonMarkdown',
    example_markdown = p_lesson ->> 'exampleMarkdown', exercise = p_lesson -> 'exercise',
    review_notes = p_review, error = null, ready_at = now()
    where id = p_unit_id;
  delete from public.unit_drafts where unit_id = p_unit_id;
  return true;
end;
$$;


-- Un fallo pertenece a una sola unidad. El curso se finaliza cuando ya no quedan pendientes.
create function public.fail_lesson(p_unit_id uuid, p_reason text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_course_id uuid;
  v_course_status public.course_status;
  v_unit public.units;
begin
  select course_id into v_course_id from public.units where id = p_unit_id;
  if not found then return false; end if;
  select status into v_course_status from public.courses where id = v_course_id for update;
  select * into v_unit from public.units where id = p_unit_id for update;
  if not found or v_course_status not in ('queued', 'generating')
    or v_unit.status in ('ready', 'failed') then return false; end if;
  if exists (select 1 from public.units where course_id = v_course_id
    and position < v_unit.position and status not in ('ready', 'failed')) then
    raise exception 'Hay una lección anterior pendiente';
  end if;
  update public.units set status = 'failed', error = p_reason where id = p_unit_id;
  -- Conservar el checkpoint solo servidor para diagnóstico; no se vuelve a ejecutar una unidad failed.
  return true;
end;
$$;

-- Compatibilidad con arranques anteriores: solo retomar cursos que aún estaban abiertos.
-- No reabrir un curso histórico partial/failed ni alterar sus lecciones.
create or replace function public.reopen_rejected_courses(p_run_prefix text)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_course_id uuid;
begin
  for v_course_id in select c.id from public.courses c
    where starts_with(c.workflow_run_id, p_run_prefix) and c.status in ('queued', 'generating')
      and exists (select 1 from public.units u where u.course_id = c.id and u.status = 'needs_review')
    order by c.created_at for update
  loop
    update public.units set status = 'queued' where course_id = v_course_id and status = 'needs_review';
    return next v_course_id;
  end loop;
end;
$$;

revoke all on function public.publish_lesson(uuid,jsonb,jsonb,jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.fail_lesson(uuid,text) from public, anon, authenticated;
revoke all on function public.reopen_rejected_courses(text) from public, anon, authenticated;
grant execute on function public.publish_lesson(uuid,jsonb,jsonb,jsonb,jsonb) to service_role;
grant execute on function public.fail_lesson(uuid,text) to service_role;
grant execute on function public.reopen_rejected_courses(text) to service_role;
