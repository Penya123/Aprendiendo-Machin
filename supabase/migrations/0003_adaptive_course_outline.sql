-- No se conoce el total hasta guardar el índice. Conservar las unidades existentes:
-- sus IDs, contenidos, intentos y refuerzos no se modifican.
alter table public.courses alter column lesson_count drop default;
alter table public.courses alter column lesson_count drop not null;

with totals as (
  select c.id, nullif(count(u.id), 0)::smallint as total
  from public.courses c left join public.units u on u.course_id = c.id group by c.id
)
update public.courses c set lesson_count = totals.total from totals
where c.id = totals.id and c.lesson_count is distinct from totals.total;

-- Serializa escritores por curso. Título, resumen, total e índice se guardan en
-- una transacción. Ante un error se revierte todo; el primer índice completo gana.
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

  insert into public.units (course_id, position, title, objective)
    select p_course_id, position::smallint, u ->> 'title', u ->> 'objective'
    from jsonb_array_elements(p_plan -> 'units') with ordinality as entry(u, position);
  update public.courses set title = p_plan ->> 'title', summary = p_plan ->> 'summary',
    lesson_count = v_count where id = p_course_id;
end;
$$;

revoke all on function public.save_course_plan(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_course_plan(uuid, jsonb) to service_role;
