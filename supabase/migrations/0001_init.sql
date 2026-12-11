-- =====================================================================
-- Deskathon · esquema inicial de la base de datos (Supabase PostgreSQL)
-- Archivo: supabase/migrations/0001_init.sql
--
-- Modelo de acceso
--   * Cada alumno usa una sesión anónima de Supabase Auth (auth.uid()).
--   * El navegador (rol "authenticated") solo puede LEER sus propios datos
--     y crear su curso. Todo lo demás (generación, calificación, refuerzo,
--     eventos) lo escribe el servidor con SUPABASE_SECRET_KEY (service_role),
--     que se salta RLS.
--   * Las respuestas correctas del quiz viven en public.question_answers,
--     tabla sin políticas y sin privilegios para anon/authenticated:
--     el cliente no puede leerlas nunca.
-- =====================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.course_status as enum ('queued', 'generating', 'ready', 'partial', 'failed');
create type public.unit_status   as enum ('queued', 'generating', 'ready', 'needs_review', 'failed');
create type public.course_level  as enum ('beginner', 'intermediate', 'advanced');
create type public.workflow_agent as enum ('designer', 'researcher', 'reviewer', 'system');

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Cursos
-- ---------------------------------------------------------------------
create table public.courses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic         text not null check (char_length(btrim(topic)) between 2 and 200),
  title         text,
  summary       text,
  level         public.course_level not null default 'beginner',
  lesson_count  smallint not null default 3 check (lesson_count between 1 and 20),
  status        public.course_status not null default 'queued',
  workflow_run_id text,                       -- id devuelto por start() de Vercel Workflow
  error         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index courses_user_id_idx on public.courses (user_id, created_at desc);
create trigger courses_set_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Unidades (lecciones del índice). Se crean al guardar el plan y se
-- actualizan por ID conforme el workflow las termina.
-- ---------------------------------------------------------------------
create table public.units (
  id              uuid primary key default gen_random_uuid(),
  course_id       uuid not null references public.courses (id) on delete cascade,
  position        smallint not null check (position >= 1),
  title           text not null,
  objective       text not null,              -- objetivo de aprendizaje de la unidad
  status          public.unit_status not null default 'queued',
  lesson_markdown text,                       -- lección escrita (Markdown, sin HTML crudo)
  example_markdown text,                      -- ejemplo trabajado
  exercise        jsonb,                      -- { prompt, hints[], solution } del ejercicio
  review_notes    jsonb,                      -- salida estructurada del Revisor
  revision_round  smallint not null default 0, -- rondas automáticas de corrección
  error           text,
  ready_at        timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (course_id, position)
);
create index units_course_id_idx on public.units (course_id, position);
create trigger units_set_updated_at before update on public.units
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Fuentes recuperadas por el Investigador para una unidad.
-- "ref" es el ID que asigna la app (p. ej. 'S1') y que aparece en las citas.
-- ---------------------------------------------------------------------
create table public.sources (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  ref         text not null check (ref ~ '^[A-Za-z0-9_-]{1,32}$'),
  title       text not null,
  url         text not null check (url ~* '^https?://'),
  excerpts    text[] not null default '{}',   -- fragmentos devueltos por parallelSearch
  query       text,                           -- búsqueda que la produjo
  retrieved_at timestamptz not null default now(),
  unique (unit_id, ref),
  unique (unit_id, id)                        -- destino de la FK compuesta de citations
);
create index sources_unit_id_idx on public.sources (unit_id);

-- ---------------------------------------------------------------------
-- Citas: cada afirmación de la lección apunta a una fuente DE LA MISMA
-- unidad. La FK compuesta (unit_id, source_id) lo garantiza en la BD.
-- ---------------------------------------------------------------------
create table public.citations (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  source_id   uuid not null,
  claim       text not null,                  -- afirmación respaldada
  excerpt     text,                           -- fragmento concreto que la respalda
  created_at  timestamptz not null default now(),
  foreign key (unit_id, source_id) references public.sources (unit_id, id) on delete cascade
);
create index citations_unit_id_idx on public.citations (unit_id);
create index citations_source_id_idx on public.citations (source_id);

-- ---------------------------------------------------------------------
-- Preguntas del quiz y sus opciones (visibles para el alumno)
-- ---------------------------------------------------------------------
create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  position    smallint not null check (position >= 1),
  prompt      text not null,
  objective   text not null,                  -- objetivo que evalúa (para el refuerzo)
  created_at  timestamptz not null default now(),
  unique (unit_id, position)
);
create index questions_unit_id_idx on public.questions (unit_id, position);

create table public.question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  position    smallint not null check (position >= 1),
  label       text not null,
  unique (question_id, position),
  unique (question_id, id)                    -- destino de FKs compuestas
);
create index question_options_question_id_idx on public.question_options (question_id, position);

-- ---------------------------------------------------------------------
-- Respuesta correcta + justificación. SOLO servidor.
-- ---------------------------------------------------------------------
create table public.question_answers (
  question_id       uuid primary key references public.questions (id) on delete cascade,
  correct_option_id uuid not null,
  explanation       text not null,            -- justificación que se muestra tras contestar
  foreign key (question_id, correct_option_id)
    references public.question_options (question_id, id) on delete cascade
);

-- ---------------------------------------------------------------------
-- Intentos del quiz (los inserta el servidor tras calificar en código)
-- ---------------------------------------------------------------------
create table public.quiz_attempts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  unit_id            uuid not null references public.units (id) on delete cascade,
  question_id        uuid not null,
  selected_option_id uuid not null,
  is_correct         boolean not null,
  failed_objective   text,                    -- se rellena cuando is_correct = false
  created_at         timestamptz not null default now(),
  foreign key (question_id, selected_option_id)
    references public.question_options (question_id, id) on delete cascade,
  foreign key (question_id) references public.questions (id) on delete cascade,
  check (is_correct or failed_objective is not null)
);
create index quiz_attempts_user_unit_idx on public.quiz_attempts (user_id, unit_id, created_at desc);
create index quiz_attempts_question_idx on public.quiz_attempts (question_id);

-- ---------------------------------------------------------------------
-- Prácticas de refuerzo: una por alumno y objetivo fallado en una unidad.
-- ---------------------------------------------------------------------
create table public.reinforcements (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  course_id        uuid not null references public.courses (id) on delete cascade,
  unit_id          uuid not null references public.units (id) on delete cascade,
  attempt_id       uuid references public.quiz_attempts (id) on delete set null,
  objective        text not null,             -- objetivo fallado
  status           public.unit_status not null default 'queued',
  title            text,
  content_markdown text,                      -- explicación de refuerzo
  exercise         jsonb,                     -- práctica específica
  review_notes     jsonb,                     -- comprobación del Revisor
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, unit_id, objective)        -- reintentar = actualizar la misma fila
);
create index reinforcements_user_course_idx on public.reinforcements (user_id, course_id);
create index reinforcements_unit_idx on public.reinforcements (unit_id);
create trigger reinforcements_set_updated_at before update on public.reinforcements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Eventos del workflow (acciones reales para la demo, sin razonamiento
-- interno del modelo).
-- ---------------------------------------------------------------------
create table public.workflow_events (
  id               bigint generated always as identity primary key,
  course_id        uuid not null references public.courses (id) on delete cascade,
  unit_id          uuid references public.units (id) on delete cascade,
  reinforcement_id uuid references public.reinforcements (id) on delete cascade,
  agent            public.workflow_agent not null default 'system',
  step             text not null check (step in
                     ('plan', 'research', 'draft', 'review', 'save', 'retry',
                      'grade', 'reinforce', 'error')),
  message          text not null,             -- texto corto y visible: "Buscando fuentes para la lección 2"
  payload          jsonb not null default '{}',
  created_at       timestamptz not null default now()
);
create index workflow_events_course_idx on public.workflow_events (course_id, id);

-- =====================================================================
-- Row Level Security
-- =====================================================================

-- Dueño de un curso (security definer para no encadenar RLS en cada política)
create or replace function public.owns_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id and c.user_id = (select auth.uid())
  );
$$;

create or replace function public.owns_unit(p_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.units u
    join public.courses c on c.id = u.course_id
    where u.id = p_unit_id and c.user_id = (select auth.uid())
  );
$$;

revoke all on function public.owns_course(uuid) from public, anon;
revoke all on function public.owns_unit(uuid)   from public, anon;
grant execute on function public.owns_course(uuid) to authenticated, service_role;
grant execute on function public.owns_unit(uuid)   to authenticated, service_role;

alter table public.courses          enable row level security;
alter table public.units            enable row level security;
alter table public.sources          enable row level security;
alter table public.citations        enable row level security;
alter table public.questions        enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answers enable row level security;
alter table public.quiz_attempts    enable row level security;
alter table public.reinforcements   enable row level security;
alter table public.workflow_events  enable row level security;

-- Cursos: el alumno ve los suyos y puede crear uno a su nombre.
create policy "courses: leer propios" on public.courses
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "courses: crear propio" on public.courses
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'queued');

-- Contenido generado: solo lectura del dueño del curso.
create policy "units: leer propias" on public.units
  for select to authenticated
  using (public.owns_course(course_id));

create policy "sources: leer propias" on public.sources
  for select to authenticated
  using (public.owns_unit(unit_id));

create policy "citations: leer propias" on public.citations
  for select to authenticated
  using (public.owns_unit(unit_id));

create policy "questions: leer propias" on public.questions
  for select to authenticated
  using (public.owns_unit(unit_id));

create policy "question_options: leer propias" on public.question_options
  for select to authenticated
  using (exists (
    select 1 from public.questions q
    where q.id = question_id and public.owns_unit(q.unit_id)
  ));

-- question_answers: RLS activado y SIN políticas => nadie salvo service_role.

create policy "quiz_attempts: leer propios" on public.quiz_attempts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "reinforcements: leer propios" on public.reinforcements
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "workflow_events: leer propios" on public.workflow_events
  for select to authenticated
  using (public.owns_course(course_id));

-- =====================================================================
-- Privilegios (defensa extra además de RLS)
-- =====================================================================
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on
  public.courses, public.units, public.sources, public.citations,
  public.questions, public.question_options, public.quiz_attempts,
  public.reinforcements, public.workflow_events
  to authenticated;
grant insert (topic, level, lesson_count) on public.courses to authenticated;
revoke all on public.question_answers from anon, authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- Opcional: Realtime para ver el índice y el estado sin hacer polling.
-- Descomentar si el frontend se suscribe con supabase.channel(...).
-- =====================================================================
-- alter publication supabase_realtime add table public.courses, public.units, public.reinforcements, public.workflow_events;
