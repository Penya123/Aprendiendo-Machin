# Deskathon · contexto compartido para el equipo y los agentes

Este archivo es el punto de partida de las sesiones de Codex, Claude u otro asistente. Va en la raíz del repositorio. Si la herramienta necesita que se le indique el contexto, pídele que lea `AGENTS.md` al iniciar la sesión.

## Objetivo del producto

Una persona escribe únicamente **qué quiere aprender** y recibe un curso que puede empezar a estudiar en la web. El agente encuentra las fuentes, arma el plan y entrega las lecciones escritas, los ejercicios y el quiz. La app guarda el progreso y prepara una práctica enfocada en un error que cometió el alumno.

**Usuario principal de la demo:** una persona autodidacta. La entrada obligatoria es un solo campo, `topic`. El valor por defecto de la demo es un minicurso de **tres lecciones para principiantes**. El tema de referencia para grabar es **«Punteros en C»**. La generación debe funcionar para otros temas y el equipo probará al menos uno adicional.

**Recorrido de entrega**

1. En una sesión nueva, escribir «Punteros en C» y pulsar **Generar curso**.
2. Ver el índice en cuanto se guarde y abrir una lección conforme esté lista. El minicurso terminado contiene tres lecciones, ejemplos, ejercicios y un quiz funcional.
3. Abrir una fuente que el agente encontró y que respalda una explicación de la lección.
4. Contestar una pregunta del quiz, ver el resultado y, ante un error, abrir la práctica de refuerzo que el agente agregó al curso.
5. Recargar y comprobar que el curso y el intento siguen disponibles.

**Ampliaciones tras completar el recorrido:** duración y nivel configurables, carga de temarios, modo docente con Classroom y Forms, e integración con Deska para el bono. Si el tiempo aprieta, integrar y grabar el recorrido principal tiene prioridad. El esquema de datos ya reserva `level` y `lesson_count` en `courses` (por defecto `beginner` y `3`), así que la ampliación de duración y nivel no necesita migración.

## Tecnologías del MVP y configuración inicial

**Stack base:** un solo proyecto Next.js con TypeScript, desplegado en Vercel. El navegador habla con las rutas de la app. El servidor conecta Supabase, AI Gateway y el workflow. Codex y Claude son herramientas que cada persona puede usar para programar la misma app.

| Parte | Tecnología o paquete | Uso y responsable |
| --- | --- | --- |
| **Interfaz** | React con **Next.js App Router**, `typescript` y `tailwindcss` | Portada, visor de lecciones, estado de generación y pantallas del quiz. **Frontend**. |
| **Lecciones escritas** | `react-markdown` + `remark-gfm` | Mostrar Markdown con bloques de código, tablas y enlaces. Renderizar el Markdown generado con el soporte de HTML crudo desactivado. **Frontend**. [Documentación](https://github.com/remarkjs/react-markdown) |
| **API** | **Next.js Route Handlers**, bajo `src/app/api/` (o `app/api/` si el repo no usa `src/`) | Recibir el tema, devolver el curso y consultar lecciones por ID. **Backend**. [Documentación](https://nextjs.org/docs/app/getting-started/route-handlers) |
| **Base de datos y acceso** | **Supabase PostgreSQL + Auth**, `@supabase/supabase-js` y `@supabase/ssr` | Guardar cursos, lecciones, fuentes, citas, preguntas, intentos, prácticas y eventos. Usar sesión anónima y políticas RLS para los datos del usuario. El esquema está en `supabase/migrations/0001_init.sql` (ver [Base de datos](#base-de-datos)). **Backend**. [Configuración SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs) |
| **Modelo del producto** | **GPT‑5.4 mini** mediante **Vercel AI SDK** (`ai`) y **AI Gateway** | Usar `openai/gpt-5.4-mini` para los tres agentes, con instrucciones y entradas distintas. **Agentes**. [Modelo en AI Gateway](https://vercel.com/ai-gateway/models/openai/gpt-5.4-mini) |
| **Validación** | `zod` + `generateText` con `Output.object({ schema })` | Definir un esquema para plan, lección, revisión y refuerzo en `src/contracts/schemas.ts`. Compartir los tipos de API entre las partes que los usan. **Backend y Agentes**. [Salidas estructuradas](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) |
| **Búsqueda de fuentes** | **Parallel Search** con `gateway.tools.parallelSearch()` de `ai` | Recuperar enlaces y fragmentos reales por objetivo de aprendizaje. **Agentes**. [Documentación](https://vercel.com/ai-gateway/models/parallel/search) |
| **Generación en segundo plano** | **Vercel Workflow**, paquete `workflow` | Usar `withWorkflow` en `next.config.ts` e iniciar el proceso con `start()` desde el servidor. Guardar el ID de la ejecución en `courses.workflow_run_id`. Priorizar el índice y la primera lección. **Backend y Agentes**. [Configuración en Next.js](https://workflow-sdk.dev/docs/getting-started/next) |
| **Quiz y refuerzo** | TypeScript en el servidor, Zod y PostgreSQL | Calificar opciones, guardar intentos y disparar el refuerzo con los agentes. **Evaluación**. |
| **Integración y despliegue** | **GitHub + Vercel** | Ramas por rol, repo público para la entrega y URL desplegada para probar el recorrido. **Backend y Evaluación**. |

### Instalación y variables

Si el proyecto Next.js ya está creado, estas son las dependencias adicionales del MVP. El ejemplo usa npm. Si el repo ya tiene otro gestor, usar el correspondiente al lockfile.

```bash
npm install ai zod workflow @supabase/supabase-js @supabase/ssr react-markdown remark-gfm
```

Documentar estos nombres en `.env.example`. Usar valores reales en `.env.local` y en el entorno de Vercel. Los dos primeros son la configuración pública de Supabase. Las claves de administración y de IA son exclusivas del servidor. [Claves de Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Autenticación de AI Gateway](https://ai-sdk.dev/unauthenticated-ai-gateway)

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
AI_GATEWAY_API_KEY=
```

**Configuración de Supabase**

1. En el panel de Supabase, activar **Anonymous sign-ins** (Authentication → Sign In / Providers). Sin esto no hay sesión anónima y RLS bloquea todo.
2. Aplicar `supabase/migrations/0001_init.sql` con `supabase db push` o pegándolo en el SQL Editor.
3. Opcional: si el frontend se suscribe con `supabase.channel(...)` para ver el índice y el estado sin polling, descomentar la última línea de la migración, que agrega `courses`, `units`, `reinforcements` y `workflow_events` a la publicación de Realtime.

Backend prepara la configuración compartida y comprueba que `npm run dev` arranque con el workflow. Agentes prueba una llamada estructurada y una búsqueda desde el servidor. Frontend y Evaluación pueden arrancar con los ejemplos de la API (`src/contracts/fixtures/`) mientras se conectan los servicios. Usar Playwright para automatizar el recorrido si queda margen tras la prueba manual.

**Tecnologías para las ampliaciones:** `pdfjs-dist` para PDF con texto seleccionable, OAuth de Google con Classroom API y Forms API para el modo docente, y HTML/CSS/JavaScript con `panel.json` y el SDK de Deska para el bono. Cada ampliación se retoma cuando esté integrado el flujo base.

### Estructura del repositorio

Una carpeta por rol para que cada persona trabaje en paralelo sin pisar a las demás. Si el repo no usa `src/`, quitar ese nivel y el resto queda igual.

```
AGENTS.md
.env.example
next.config.ts                    # withWorkflow(...)
supabase/
  migrations/
    0001_init.sql                 # esquema inicial + RLS (BACKEND)
src/
  app/                            # FRONTEND
    page.tsx                      # portada: campo topic + "Generar curso"
    courses/[courseId]/
      page.tsx                    # índice + estado de generación
      units/[unitId]/page.tsx     # lección, ejercicio, fuentes, quiz, refuerzo
    api/                          # BACKEND (contratos)
      courses/route.ts            # POST { topic } → 202 { courseId }
      courses/[courseId]/route.ts # GET curso + unidades
      units/[unitId]/route.ts     # GET unidad completa
      units/[unitId]/quiz-attempts/route.ts   # POST (EVALUACIÓN)
  components/                     # FRONTEND
    TopicForm.tsx  GenerationProgress.tsx  CourseIndex.tsx
    LessonView.tsx                # react-markdown, sin HTML crudo
    SourceList.tsx  QuizForm.tsx  ReinforcementCard.tsx
  contracts/                      # COMPARTIDO, lo publica Backend primero
    schemas.ts                    # Zod: Plan, Lesson, Review, Reinforcement, QuizAttempt
    api.ts                        # tipos de request/response
    fixtures/                     # plan.json, unit-ready.json, attempt-failed.json
  agents/                         # AGENTES
    model.ts                      # gateway + openai/gpt-5.4-mini
    designer.ts                   # planear, redactar, reforzar
    researcher.ts                 # parallelSearch
    reviewer.ts
    prompts/
  workflows/                      # BACKEND + AGENTES
    generate-course.ts            # planear → investigar → redactar → revisar → guardar
    generate-reinforcement.ts
  evaluation/                     # EVALUACIÓN
    grade.ts                      # califica en código, detecta objetivo fallado
    trigger-reinforcement.ts
  db/                             # BACKEND
    supabase/server.ts            # cliente SSR con la sesión del alumno
    supabase/admin.ts             # cliente con SUPABASE_SECRET_KEY, solo servidor
    supabase/client.ts            # cliente del navegador
    repositories/                 # courses.ts, units.ts, attempts.ts, events.ts
  lib/
    citations.ts                  # verifica que las citas apunten a fuentes de la unidad
e2e/                              # EVALUACIÓN, Playwright del recorrido
deska-panel/                      # bono, después: panel.json + HTML/JS
```

La pieza clave es `src/contracts/`. Backend la sube en los primeros 30 minutos con los fixtures, y Frontend y Evaluación arrancan contra esos ejemplos sin esperar a los agentes. Solo `src/db/supabase/admin.ts` lee `SUPABASE_SECRET_KEY`, y nunca se importa desde un componente de cliente.

### Agentes del producto

| Agente | Recibe | Entrega |
| --- | --- | --- |
| **Diseñador** | Tema para planear. Objetivo y fuentes para redactar. Objetivo fallado y lección aprobada para reforzar. | Índice, lección con ejemplo y ejercicio, preguntas con justificación, o práctica específica. |
| **Investigador** | Objetivo de aprendizaje y, si corresponde, qué evidencia faltó. | Resultados de una búsqueda real con título, URL y fragmentos. La app asigna los IDs de fuente. |
| **Revisor** | Borrador, afirmaciones, preguntas y fragmentos de evidencia. | Aprobación o correcciones puntuales, con indicación de si falta buscar evidencia. |

El workflow coordina `planear → investigar → redactar → revisar → guardar`. En cada lección, el backend comprueba que las citas apunten a fuentes recuperadas para esa unidad. La base de datos lo refuerza: `citations` tiene una clave foránea compuesta `(unit_id, source_id)` hacia `sources`, así que una cita a una fuente de otra unidad falla al insertarse. Si falta evidencia, la unidad vuelve al Investigador. Si requiere una corrección, vuelve al Diseñador. Para la demo, aplicar una ronda automática de corrección (contada en `units.revision_round`) y dejar la unidad como `needs_review` si sigue sin respaldo. Conservar las unidades ya listas y actualizar por ID al reintentar.

Las respuestas correctas del quiz se guardan en el servidor, en `question_answers`, que el cliente no puede leer. La calificación de opción múltiple se calcula en código. El resultado identifica el objetivo fallado, con el que el Diseñador produce una práctica y el Revisor comprueba su explicación antes de mostrarla. Registrar acciones reales del workflow para la demo en `workflow_events` sin mostrar razonamiento interno del modelo.

### Base de datos

El esquema inicial está en `supabase/migrations/0001_init.sql`. Los cambios posteriores van en migraciones nuevas (`0002_...sql`), no editando la primera, y se reflejan en `src/contracts/`.

**Modelo de acceso**

- Cada alumno usa una **sesión anónima** de Supabase Auth (`auth.uid()`).
- El navegador (rol `authenticated`) solo puede **leer** sus propios datos y **crear su curso** (columnas `topic`, `level`, `lesson_count`, con `status = 'queued'`).
- Todo lo demás (generación, calificación, refuerzo, eventos) lo escribe el **servidor** con `SUPABASE_SECRET_KEY`, que se salta RLS. Al escribir con ese cliente, comprobar en código que el curso o la unidad pertenecen al usuario de la sesión.
- `question_answers` tiene RLS activado **sin políticas** y sin privilegios para `anon` ni `authenticated`: solo el servidor la lee. La respuesta correcta y su justificación se devuelven en el resultado del intento, nunca en `GET /api/units/:unitId`.

**Tablas**

| Tabla | Contenido | Quién escribe |
| --- | --- | --- |
| `courses` | Tema, título, resumen, `level`, `lesson_count`, estado, `workflow_run_id`, error. | Navegador crea; servidor actualiza |
| `units` | Lecciones del índice: posición, título, objetivo, estado, `lesson_markdown`, `example_markdown`, `exercise` (JSON), `review_notes`, `revision_round`. Se crean al guardar el plan y se actualizan por ID. | Servidor |
| `sources` | Fuentes del Investigador por unidad: `ref` asignado por la app (p. ej. `S1`), título, URL, fragmentos, búsqueda que la produjo. | Servidor |
| `citations` | Afirmación de la lección + fragmento que la respalda, apuntando a una fuente de la misma unidad. | Servidor |
| `questions` / `question_options` | Preguntas del quiz con su objetivo evaluado y sus opciones. | Servidor |
| `question_answers` | Opción correcta y justificación. **Solo servidor.** | Servidor |
| `quiz_attempts` | Una fila por pregunta contestada: opción elegida, `is_correct` y `failed_objective` si falló. | Servidor, tras calificar |
| `reinforcements` | Práctica de refuerzo por alumno, unidad y objetivo fallado (única: reintentar actualiza la misma fila). Tiene estado, contenido, ejercicio y revisión. | Servidor |
| `workflow_events` | Acciones visibles del workflow: agente (`designer`, `researcher`, `reviewer`, `system`), paso (`plan`, `research`, `draft`, `review`, `save`, `retry`, `grade`, `reinforce`, `error`) y un mensaje corto. | Servidor |

### Contratos para trabajar en paralelo

El responsable de backend publica los tipos compartidos al arrancar en `src/contracts/` (`schemas.ts`, `api.ts` y `fixtures/`). Las rutas de esta tabla son el contrato inicial. Si cambia una, actualizar juntos el tipo, el consumidor y el ejemplo de respuesta.

| Ruta | Contrato mínimo | Responsable |
| --- | --- | --- |
| `POST /api/courses` | `{ topic }` → `202` con `{ courseId }`. | Backend |
| `GET /api/courses/:courseId` | Título, estado del curso y lista ordenada de unidades con `id`, `title` y `status`. | Backend |
| `GET /api/units/:unitId` | Lección, ejercicio, fuentes y preguntas con sus opciones (sin la respuesta correcta). Incluir la práctica de refuerzo del alumno si ya está disponible. | Backend, con el contrato de evaluación |
| `POST /api/units/:unitId/quiz-attempts` | Selecciones por ID de pregunta → puntuación, objetivo fallado y estado de la práctica. | Evaluación |

**Estados**

- Unidades y prácticas de refuerzo: `queued`, `generating`, `ready`, `needs_review` y `failed`.
- Cursos: `queued`, `generating`, `ready`, `partial` (alguna unidad quedó en `needs_review` o `failed`) y `failed`.

Los ejemplos válidos del plan, de una lección lista y de un intento fallido viven en `src/contracts/fixtures/` (`plan.json`, `unit-ready.json`, `attempt-failed.json`). Esos datos de prueba permiten que la interfaz y la evaluación avancen en paralelo. La entrega se graba con generación y búsqueda reales.

## Reparto para cuatro personas

Los roles se asignan a personas. Cada persona puede usar su propio asistente de programación. **Backend para José Ángel** es una propuesta. Los otros tres lugares se reparten en el equipo.

| Rol | Arranca con | Entrega verificable |
| --- | --- | --- |
| **1. Backend, datos e integración — José Ángel (sugerido)** | Crear el proyecto compartido, publicar `src/contracts/` con los fixtures, activar Anonymous sign-ins y aplicar la migración en Supabase, y definir cómo se arranca el workflow. | Sesión anónima, esquema de datos, API de cursos y lecciones, persistencia y despliegue en Vercel. Integra los cambios al flujo completo. Carpetas: `src/app/api/`, `src/db/`, `src/contracts/`, `supabase/`. |
| **2. Agentes e investigación** | Probar una llamada estructurada y una búsqueda real de una lección sobre punteros. Compartir la forma del plan y de la lección con Backend y Frontend. | Funciones de Diseñador, Investigador y Revisor conectadas. Genera una lección con evidencia real, maneja una revisión fallida y comparte las funciones para crear y revisar el refuerzo. Carpetas: `src/agents/`, `src/workflows/` (con Backend). |
| **3. Frontend y experiencia de estudio** | Montar la portada de un campo y el visor con los fixtures de `src/contracts/`. | Entrada por tema, progreso de generación, índice, lecciones, fuentes, formulario del quiz y pantalla de refuerzo. Conecta con la API y comprueba que el recorrido se entienda también en móvil. Carpetas: `src/app/` (páginas), `src/components/`. |
| **4. Evaluación, pruebas y entrega** | Definir con Backend el formato del intento y del resultado. Implementar la calificación y el disparador de la práctica con la interfaz que entregue Agentes. | Quiz que guarda el intento y muestra refuerzo tras un error. Ejecuta la prueba de punta a punta, prepara el guion de dos minutos y coordina la grabación. Si el flujo queda listo, toma el panel de Deska. Carpetas: `src/evaluation/`, `quiz-attempts/route.ts`, `e2e/`, `deska-panel/`. |

### Orden de integración

1. **Primeros 20–30 minutos.** Asignar una persona a cada rol, compartir el repo, aplicar la migración y publicar `src/contracts/` con rutas, tipos y un fixture por respuesta. Cada persona puede empezar su parte con este archivo y una rama propia.
2. **Primer recorrido integrado.** Una entrada real crea un curso, el workflow genera una lección con fuente y el navegador la abre. Conectar esto en cuanto cada capa tenga lo mínimo.
3. **Entrega base.** Terminar las tres lecciones, calificar el quiz y generar el refuerzo. Probar un segundo tema, recargar el curso y comprobar cómo se ve cuando una generación falla.
4. **Primera grabación.** Mostrar un tema escrito desde una sesión nueva, el curso terminado, una fuente y una práctica que aparece tras el error. La actividad del agente debe corresponder a acciones reales registradas en `workflow_events`. Después de grabar esta versión, dedicar el margen al panel y al pulido.

## Cómo empezar cada sesión con un asistente

Copiar este mensaje y completar los corchetes.

```text
Lee AGENTS.md en la raíz del repositorio. Mi rol es [rol] y mi tarea actual es [entregable verificable]. Revisa el estado de la rama, la implementación existente, los contratos en src/contracts/ y el esquema en supabase/migrations/ antes de editar. Reutiliza los tipos y funciones que ya estén integrados. Trabaja dentro de las carpetas de mi rol. Si dependes de otra parte, identifica el campo o endpoint exacto y avanza con el fixture acordado. Trabaja sobre el flujo de la demo. Al terminar deja el cambio listo para integrar y resume qué funciona, cómo lo probaste y qué dependencia queda pendiente.
```

Para retomar desde otro chat, deja en el PR o en el hilo del equipo **rama y último commit, cambio terminado, comandos o recorrido de prueba y próximo paso**. Los cambios de alcance y contrato se reflejan en este archivo, en `src/contracts/` y, si tocan datos, en una migración nueva.

## Rúbrica y entrega

Resultado terminado **30**, trabajo real de los agentes **25**, facilidad para el consumidor **20**, originalidad **15**, video y descripción **10**. La parte distintiva de la demo es el refuerzo que aparece dentro del curso a partir del error de un alumno. La entrega oficial pide repo público, video de hasta **2 minutos** visible sin cuenta y una descripción. El video y el código son los materiales que revisa el jurado. [Rúbrica y reglas oficiales](https://deskathon.deska.dev/en-vivo)

**Bono Deska, después del recorrido principal.** Hasta **7 puntos** por el panel y **3 adicionales** por acciones para otros agentes. El panel puede importar un JSON de un curso exportado desde la web, mostrar las lecciones y ofrecer `consultarLeccion` sobre el contenido local. Deska exige que los paneles con permiso `agent` operen sin acceso a hosts externos. Para la entrega, mostrar el panel en el video y documentar la instalación en el README. [Reglas del bono](https://deskathon.deska.dev/en-vivo) · [Acciones y permisos del panel](https://www.deska.dev/docs/panel-mcp)
