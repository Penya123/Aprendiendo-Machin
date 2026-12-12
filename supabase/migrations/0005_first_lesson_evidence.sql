-- Evidencia inicial persistente y entrega atómica del índice con las fuentes de la primera lección.
-- Aplicar antes de usar el backend nuevo. Ningún cambio de los contratos HTTP.
create table public.course_research (
  course_id uuid primary key references public.courses(id) on delete cascade,
  research jsonb not null
);
alter table public.course_research enable row level security;
revoke all on public.course_research from public, anon, authenticated;
grant all on public.course_research to service_role;

create function public.save_course_plan_with_evidence(
  p_course_id uuid, p_plan jsonb, p_first_research jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.course_status;
  v_first uuid;
begin
  select status into v_status from public.courses where id = p_course_id for update;
  if not found then raise exception 'El curso no existe'; end if;
  if v_status not in ('queued', 'generating') then return; end if;
  -- El primer plan gana, incluida su evidencia. Un reintento nunca cambia el checkpoint.
  if exists (select 1 from public.units where course_id = p_course_id) then return; end if;
  perform public.save_course_plan(p_course_id, p_plan);
  if p_first_research is not null then
    if jsonb_typeof(p_first_research -> 'sources') is distinct from 'array'
       or jsonb_array_length(p_first_research -> 'sources') = 0
       or jsonb_typeof(p_first_research -> 'searchIds') is distinct from 'array' then
      raise exception 'Evidencia inicial inválida';
    end if;
    select id into strict v_first from public.units where course_id = p_course_id and position = 1;
    insert into public.unit_drafts(unit_id, state) values (v_first, jsonb_build_object(
      'phase', 'write', 'round', 0, 'corrections', 0, 'next', 'draft',
      'research', p_first_research, 'lesson', null, 'review', null, 'absorbedUnitId', null
    ));
  end if;
  delete from public.course_research where course_id = p_course_id;
end;
$$;
revoke all on function public.save_course_plan_with_evidence(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_course_plan_with_evidence(uuid,jsonb,jsonb) to service_role;
