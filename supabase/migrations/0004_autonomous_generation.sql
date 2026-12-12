-- =====================================================================
-- Generación autónoma y secuencial de lecciones.
--
--   * courses.plan_objectives: objetivos del índice original. El curso solo
--     está completo cuando las lecciones aprobadas los cubren todos.
--   * units.objectives: objetivos que enseña la lección (varios si se fusionó).
--   * unit_drafts: progreso de la lección en curso, para retomarla tras un
--     fallo o un reinicio. Contiene las respuestas del quiz: SOLO servidor.
--   * publish_lesson, close_course, reopen_rejected_courses: transiciones
--     atómicas. Todas bloquean el curso, igual que save_course_plan.
--
-- Es compatible con el backend anterior: aplicarla antes de desplegar.
-- No modifica contenido, IDs, intentos ni refuerzos existentes.
-- =====================================================================
alter table public.courses add column plan_objectives text[];
alter table public.units add column objectives text[];
update public.units set objectives = array[objective];
alter table public.units alter column objectives set not null;
alter table public.units add constraint units_objectives_not_empty check (cardinality(objectives) > 0);
update public.courses c set plan_objectives = (
  select array_agg(u.objective order by u.position) from public.units u where u.course_id = c.id
);

create table public.unit_drafts (
  unit_id    uuid primary key references public.units (id) on delete cascade,
  state      jsonb not null,
  updated_at timestamptz not null default now()
);
create trigger unit_drafts_set_updated_at before update on public.unit_drafts
  for each row execute function public.set_updated_at();
alter table public.unit_drafts enable row level security; -- sin políticas: nadie salvo service_role
revoke all on public.unit_drafts from public, anon, authenticated;
grant all on public.unit_drafts to service_role;

-- Igual que en 0003, más los objetivos del plan y de cada unidad.
create or replace function public.save_course_plan(p_course_id uuid, p_plan jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.course_status;
  v_count integer;
begin
  select status into v_status from public.courses where id = p_course_id for update;
  if not found then raise exception 'El curso no existe'; end if;
  if exists (select 1 from public.units where course_id = p_course_id) then return; end if;
  if v_status not in ('queued', 'generating') then return; end if;

  if jsonb_typeof(p_plan -> 'units') is distinct from 'array'
     or jsonb_typeof(p_plan -> 'title') is distinct from 'string'
     or jsonb_typeof(p_plan -> 'summary') is distinct from 'string'
     or length(btrim(p_plan ->> 'title')) = 0
     or length(btrim(p_plan ->> 'summary')) = 0 then
    raise exception 'Plan inválido';
  end if;
  v_count := jsonb_array_length(p_plan -> 'units');
  if v_count not between 1 and 20 then raise exception 'El índice debe tener entre 1 y 20 unidades'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_plan -> 'units') u
    where jsonb_typeof(u -> 'title') is distinct from 'string'
       or jsonb_typeof(u -> 'objective') is distinct from 'string'
       or length(btrim(u ->> 'title')) not between 1 and 300
       or length(btrim(u ->> 'objective')) not between 1 and 2000
  ) then raise exception 'Unidad inválida'; end if;

  insert into public.units (course_id, position, title, objective, objectives)
    select p_course_id, position::smallint, u ->> 'title', u ->> 'objective', array[u ->> 'objective']
    from jsonb_array_elements(p_plan -> 'units') with ordinality as entry(u, position);
  update public.courses set title = p_plan ->> 'title', summary = p_plan ->> 'summary',
    lesson_count = v_count,
    plan_objectives = (select array_agg(u ->> 'objective' order by position)
      from jsonb_array_elements(p_plan -> 'units') with ordinality as entry(u, position))
    where id = p_course_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Publica una lección aprobada. Con p_merge = { absorbedUnitId, title,
-- objective } además absorbe la siguiente lección del índice: la borra,
-- recorre las posiciones y ajusta el total en la misma transacción.
-- Devuelve false si no había nada que publicar (ya estaba publicada o el
-- curso se cerró), para que un reintento pueda continuar sin repetirla.
-- ---------------------------------------------------------------------
create function public.publish_lesson(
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
    where course_id = v_course_id and position < v_unit.position and status <> 'ready'
  ) then raise exception 'Hay una lección anterior sin aprobar'; end if;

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

-- ---------------------------------------------------------------------
-- Cierra el curso cuando una lección agotó sus intentos: registra el motivo,
-- conserva las aprobadas y deja sin pendientes a las posteriores.
-- Devuelve el estado final, o null si no había nada que cerrar.
-- ---------------------------------------------------------------------
create function public.close_course(p_course_id uuid, p_unit_id uuid, p_reason text)
returns public.course_status
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.course_status;
begin
  select status into v_status from public.courses where id = p_course_id for update;
  if not found or v_status not in ('queued', 'generating') then return null; end if;
  update public.units set status = 'failed', error = p_reason
    where id = p_unit_id and course_id = p_course_id and status <> 'ready';
  if not found then return null; end if;
  update public.units set status = 'failed', error = 'No se generó: el curso se detuvo en una lección anterior.'
    where course_id = p_course_id and status not in ('ready', 'failed');
  delete from public.unit_drafts d using public.units u
    where u.id = d.unit_id and u.course_id = p_course_id;
  v_status := case when exists (select 1 from public.units where course_id = p_course_id and status = 'ready')
    then 'partial' else 'failed' end;
  update public.courses set status = v_status, error = p_reason where id = p_course_id;
  return v_status;
end;
$$;

-- ---------------------------------------------------------------------
-- Cursos anteriores que terminaron con lecciones en needs_review: vuelven a
-- la generación sin tocar las aprobadas. Solo los de esta máquina: otra con
-- agentes simulados no debe completar cursos reales. Tras reabrirlos no
-- quedan unidades en needs_review, así que cada curso se retoma una vez.
-- ---------------------------------------------------------------------
create function public.reopen_rejected_courses(p_run_prefix text)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_course_id uuid;
begin
  for v_course_id in
    select c.id from public.courses c
    where starts_with(c.workflow_run_id, p_run_prefix)
      and exists (select 1 from public.units u where u.course_id = c.id and u.status = 'needs_review')
    order by c.created_at for update
  loop
    update public.units set status = 'queued', error = null, revision_round = 0
      where course_id = v_course_id and status in ('needs_review', 'failed');
    update public.courses set status = 'generating', error = null where id = v_course_id;
    return next v_course_id;
  end loop;
end;
$$;

revoke all on function public.publish_lesson(uuid, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.close_course(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.reopen_rejected_courses(text) from public, anon, authenticated;
grant execute on function public.publish_lesson(uuid, jsonb, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.close_course(uuid, uuid, text) to service_role;
grant execute on function public.reopen_rejected_courses(text) to service_role;
