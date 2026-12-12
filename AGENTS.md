# Deskathon · contexto compartido para el equipo y los agentes

Este archivo es el punto de partida de las sesiones de Codex, Claude u otro asistente. Va en la raíz del repositorio. Si la herramienta necesita que se le indique el contexto, pídele que lea `AGENTS.md` al iniciar la sesión.

## Objetivo del producto

Una persona escribe únicamente **qué quiere aprender** y recibe un curso que puede empezar a estudiar en la web. El agente encuentra las fuentes, arma el plan y entrega las lecciones escritas, los ejercicios y el quiz. La app guarda el progreso y prepara una práctica enfocada en un error que cometió el alumno.

**Usuario principal de la demo:** una persona autodidacta. La entrada obligatoria es `topic`; el nivel es opcional: Principiante (por defecto), Intermedio o Avanzado. El Investigador delimita el temario antes del índice y el Diseñador decide entre 1 y 20 lecciones según el alcance y el nivel. El tema de referencia para grabar es **«Punteros en C»**. La generación debe funcionar para otros temas y el equipo probará al menos uno adicional.

**Recorrido de entrega**

1. En una sesión nueva, escribir «Punteros en C» y pulsar **Generar curso**.
2. Ver el índice en cuanto se guarde y abrir una lección conforme esté lista. El curso terminado contiene las lecciones del índice, ejemplos, ejercicios y un quiz funcional.
3. Abrir una fuente que el agente encontró y que respalda una explicación de la lección.
4. Contestar una pregunta del quiz, ver el resultado y, ante un error, abrir la práctica de refuerzo que el agente agregó al curso.
5. Recargar y comprobar que el curso y el intento siguen disponibles.

**Ampliaciones tras completar el recorrido:** duración configurable, carga de temarios, modo docente con Classroom y Forms, e integración con Deska para el bono. Si el tiempo aprieta, integrar y grabar el recorrido principal tiene prioridad. El nivel se guarda en `courses.level`. La migración `0003_adaptive_course_outline.sql` permite `lesson_count=null` antes del índice y guarda su total real de forma atómica.

## Tecnologías del MVP y configuración inicial

**Stack base:** un monorepo TypeScript con dos aplicaciones desplegadas por separado y un paquete compartido (npm workspaces):

- **`frontend/`**: Next.js desplegado en **Vercel** (Root Directory = `frontend`). Solo interfaz: no guarda secretos ni llama a los modelos.
- **`backend/`**: API HTTP y worker de generación desplegados en **AWS**. Conecta Supabase, AI Gateway y la cola de generación.
- **`packages/contracts/`**: esquemas Zod, tipos de la API y fixtures, importados por ambos como `@deskathon/contracts`.

El navegador obtiene la sesión anónima de Supabase y llama a la API del backend (`NEXT_PUBLIC_API_URL`) enviando el token de acceso en `Authorization: Bearer <token>`. El backend valida ese token con Supabase y escribe con la clave secreta. Codex y Claude son herramientas que cada persona puede usar para programar el mismo repo.

| Parte | Tecnología o paquete | Uso y responsable |
| --- | --- | --- |
| **Interfaz** | React con **Next.js App Router**, `typescript` y `tailwindcss` | Portada, visor de lecciones, estado de generación y pantallas del quiz. **Frontend**. |
| **Lecciones escritas** | `react-markdown` + `remark-gfm` | Mostrar Markdown con bloques de código, tablas y enlaces. Renderizar el Markdown generado con el soporte de HTML crudo desactivado. **Frontend**. [Documentación](https://github.com/remarkjs/react-markdown) |
| **API** | **Hono** en `backend/src/http/`, servido en **AWS Lambda + API Gateway** (adaptador `hono/aws-lambda`) y con `@hono/node-server` en local | Recibir el tema, devolver el curso y consultar lecciones por ID. Validar el token de Supabase y habilitar CORS solo para el dominio de Vercel. **Backend**. [Documentación](https://hono.dev/docs/getting-started/aws-lambda) |
| **Base de datos y acceso** | **Supabase PostgreSQL + Auth**, `@supabase/supabase-js` y `@supabase/ssr` | Guardar cursos, lecciones, fuentes, citas, preguntas, intentos, prácticas y eventos. Usar sesión anónima (creada en el navegador con `@supabase/ssr`) y políticas RLS para los datos del usuario. El backend usa `@supabase/supabase-js`. El esquema está en `supabase/migrations/0001_init.sql` (ver [Base de datos](#base-de-datos)). **Backend**. [Configuración SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs) |
| **Modelo del producto** | **GPT‑5 mini** mediante **Vercel AI SDK** (`ai`) y **AI Gateway** | Usar `openai/gpt-5-mini` para los tres agentes, con instrucciones y entradas distintas. **Agentes**. [Modelo en AI Gateway](https://vercel.com/ai-gateway/models/openai/gpt-5-mini) |
| **Validación** | `zod` + `generateText` con `Output.object({ schema })` | Definir un esquema para plan, lección, revisión y refuerzo en `packages/contracts/src/schemas.ts`. Compartir los tipos de API entre frontend y backend con ese paquete. **Backend y Agentes**. [Salidas estructuradas](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) |
| **Búsqueda de fuentes** | **Parallel Search** con `gateway.tools.parallelSearch()` de `ai` | Recuperar enlaces y fragmentos reales por objetivo de aprendizaje. **Agentes**. [Documentación](https://vercel.com/ai-gateway/models/parallel/search) |
| **Generación en segundo plano** | **Amazon SQS** + Lambda worker (`backend/src/handlers/worker.ts`) | `POST /api/courses` encola un trabajo y responde `202`. El worker ejecuta los pasos de `backend/src/workflows/`, con un mensaje por plan, por unidad y por refuerzo para no acercarse al límite de 15 minutos de Lambda. Guardar el ID del trabajo en `courses.workflow_run_id`. Priorizar el índice y la primera lección. En local, el worker puede correr en el mismo proceso. **Backend y Agentes**. [SQS con Lambda](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html) |
| **Quiz y refuerzo** | TypeScript en el backend, Zod y PostgreSQL | Calificar opciones, guardar intentos y disparar el refuerzo con los agentes. **Evaluación**. |
| **Integración y despliegue** | **GitHub + Vercel (frontend) + AWS (backend)** | Ramas por rol, repo público para la entrega y URL desplegada para probar el recorrido. La infraestructura de AWS vive como código en `backend/infra/`. **Backend y Evaluación**. |

### Instalación y variables

Dependencias del MVP por workspace, instaladas desde la raíz. El ejemplo usa npm. Si el repo ya tiene otro gestor, usar el correspondiente al lockfile.

```bash
npm install zod -w packages/contracts
npm install @supabase/ssr @supabase/supabase-js react-markdown remark-gfm -w frontend
npm install ai zod hono @hono/node-server @supabase/supabase-js @aws-sdk/client-sqs -w backend
```

Cada aplicación tiene su propio `.env.example` con los nombres; los valores reales van en `.env.local` (frontend) o `.env` (backend) y en el entorno de Vercel o de AWS. Ninguna clave secreta va al frontend. [Claves de Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Autenticación de AI Gateway](https://ai-sdk.dev/unauthenticated-ai-gateway)

```dotenv
# frontend/.env.example (Vercel): solo valores públicos
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_API_URL=              # URL de API Gateway, p. ej. https://xxxx.execute-api.us-east-1.amazonaws.com

# backend/.env.example (AWS): exclusivas del servidor
SUPABASE_URL=
SUPABASE_SECRET_KEY=
AI_GATEWAY_API_KEY=
GENERATION_QUEUE_URL=             # URL de la cola SQS
CORS_ORIGIN=                      # orígenes permitidos, separados por comas
PORT=8787                         # solo en local
AGENTS=mock                       # mock o real (real usa AI Gateway y tiene costo)
```

**Configuración de Supabase**

1. En el panel de Supabase, activar **Anonymous sign-ins** (Authentication → Sign In / Providers). Sin esto no hay sesión anónima y RLS bloquea todo.
2. Aplicar en orden las migraciones de `supabase/migrations/` (de `0001` a `0006`) con `supabase db push` o pegándolas en el SQL Editor.
3. Opcional: si el frontend se suscribe con `supabase.channel(...)` para ver el índice y el estado sin polling, descomentar la última línea de la migración, que agrega `courses`, `units`, `reinforcements` y `workflow_events` a la publicación de Realtime.

Backend prepara la configuración compartida y comprueba que `npm run dev -w backend` arranque la API y el worker en local, y `npm run dev -w frontend` la interfaz. Agentes prueba una llamada estructurada y una búsqueda desde el backend. Frontend y Evaluación pueden arrancar con los ejemplos de la API (`packages/contracts/src/fixtures/`) mientras se conectan los servicios. El frontend ya trae un **modo demo**: si `NEXT_PUBLIC_API_URL` está vacío, usa una API simulada en el navegador (`frontend/src/lib/mock-api.ts`) que imita el contrato completo, incluido el refuerzo tras un error. Al definir la variable pasa a llamar al backend real sin otros cambios. Usar Playwright para automatizar el recorrido si queda margen tras la prueba manual.

**Navegadores soportados:** versiones actuales de Chrome, Edge, Brave, Opera, Firefox y Safari. Por defecto se usan funciones *Baseline Widely available*; una función más nueva solo entra con fallback o como mejora progresiva. El frontend sigue las guías de **Modern Web Guidance** (plugin de Claude `modern-web-guidance`): HTML nativo (`<progress>`, `<details>`, `fieldset`/`radio`), `color-scheme` + `light-dark()` para los temas (claro por defecto; el interruptor del encabezado activa el oscuro con `data-color-scheme="dark"` en `<html>` y lo guarda en `localStorage`), `:user-invalid` para errores de formulario y container queries. Quien toque HTML/CSS/JS del navegador (incluido `deska-panel/`) debe consultarlas antes de escribir código.

**Tecnologías para las ampliaciones:** `pdfjs-dist` para PDF con texto seleccionable, OAuth de Google con Classroom API y Forms API para el modo docente, y HTML/CSS/JavaScript con `panel.json` y el SDK de Deska para el bono. Cada ampliación se retoma cuando esté integrado el flujo base.

### Estructura del repositorio

El frontend y el backend son aplicaciones independientes: cada una tiene su `package.json`, su `.env.example` y su despliegue. Lo único que comparten es `packages/contracts/`. Dentro de cada aplicación, una carpeta por rol para que cada persona trabaje en paralelo sin pisar a las demás.

```
AGENTS.md
README.md
.gitignore
package.json                      # npm workspaces: frontend, backend, packages/*
supabase/                         # BACKEND
  migrations/
    0001_init.sql                 # esquema inicial + RLS
    0002_courses_solo_servidor.sql
    0003_adaptive_course_outline.sql
    0004_autonomous_generation.sql
packages/
  contracts/                      # COMPARTIDO, lo publica Backend primero (@deskathon/contracts)
    package.json
    src/
      index.ts
      schemas.ts                  # Zod: Plan, Lesson, Review, Reinforcement, QuizAttempt
      api.ts                      # tipos de request/response
      fixtures/                   # plan.json, unit-ready.json, attempt-failed.json
frontend/                         # FRONTEND · Next.js en Vercel (Root Directory = frontend)
  package.json
  next.config.ts
  .env.example
  public/
  src/
    app/
      globals.css                 # tokens y clases del «fichero de biblioteca» (cajon, ficha, sello, dato, btn…), tema, progreso, prosa
      page.tsx                    # portada: campo topic + "Generar curso"
      courses/[courseId]/
        page.tsx                  # índice + estado de generación
        units/[unitId]/page.tsx   # lección, ejercicio, fuentes, quiz, refuerzo
    components/
      TopicForm.tsx  GenerationProgress.tsx  CourseIndex.tsx  CourseScreen.tsx
      UnitScreen.tsx  Markdown.tsx            # react-markdown + remark-gfm, skipHtml (sin HTML crudo)
      SourceList.tsx  CitationList.tsx  ExerciseCard.tsx  QuizForm.tsx  ReinforcementCard.tsx
    lib/
      contracts.ts                # re-exporta los tipos de @deskathon/contracts con nombres cortos
      api-client.ts               # fetch a NEXT_PUBLIC_API_URL con el token de la sesión
      mock-api.ts  fixtures/      # modo demo sin backend
      supabase/client.ts          # cliente del navegador: sesión anónima (y Realtime opcional)
backend/                          # BACKEND · API + worker en AWS
  package.json
  tsconfig.json
  .env.example
  infra/                          # IaC de AWS (SAM o CDK): API Gateway, Lambdas, cola SQS
  src/
    handlers/
      api.ts                      # Lambda de la API (hono/aws-lambda)
      worker.ts                   # Lambda consumidora de SQS: ejecuta los workflows
    local.ts                      # servidor local (@hono/node-server) + worker en proceso
    http/
      app.ts                      # instancia Hono, CORS, manejo de errores
      middleware/auth.ts          # valida Authorization: Bearer con Supabase → userId
      routes/
        courses.ts                # POST /api/courses → 202 { courseId } · GET /api/courses/:courseId
        units.ts                  # GET /api/units/:unitId
        quiz-attempts.ts          # POST /api/units/:unitId/quiz-attempts (EVALUACIÓN)
    config.ts                     # valida las variables de entorno
    agents/                       # AGENTES
      types.ts                    # entradas y fuentes de los agentes
      evidence.ts                 # procedencia literal de citas y marcadores
      model.ts                    # gateway + openai/gpt-5-mini
      designer.ts                 # planear, redactar, reforzar
      researcher.ts               # parallelSearch
      reviewer.ts
      prompts/
    workflows/                    # BACKEND + AGENTES
      generate-course.ts          # planear → investigar → redactar → revisar → guardar
      generate-reinforcement.ts
      agents.ts                   # conecta los agentes reales o simulados con el workflow
      process-job.ts              # ejecuta un mensaje; cierra como failed tras el último intento
      queue.ts                    # mensajes de la cola y cola local; falta SQS
    evaluation/                   # EVALUACIÓN
      grade.ts                    # califica en código, detecta objetivo fallado
      trigger-reinforcement.ts
    db/
      supabase/admin.ts           # cliente con SUPABASE_SECRET_KEY
      repositories/               # courses.ts, units.ts, attempts.ts, reinforcements.ts, events.ts
e2e/                              # EVALUACIÓN, Playwright del recorrido (contra las URLs desplegadas o locales)
deska-panel/                      # lector local, ejemplo, acciones MCP y capturas del Marketplace
```

La pieza clave es `packages/contracts/`. Backend la sube en los primeros 30 minutos con los fixtures, y Frontend y Evaluación arrancan contra esos ejemplos sin esperar a los agentes. `SUPABASE_SECRET_KEY` y `AI_GATEWAY_API_KEY` solo existen en el backend; el frontend no tiene ninguna clave secreta y nunca importa código de `backend/`.

### Agentes del producto

| Agente | Recibe | Entrega |
| --- | --- | --- |
| **Diseñador** | Tema para planear. Objetivo y fuentes para redactar. Objetivo fallado y lección aprobada para reforzar. | Índice, lección con ejemplo y ejercicio, preguntas con justificación, o práctica específica. |
| **Investigador** | Objetivo de aprendizaje y, si corresponde, qué evidencia faltó. | Resultados de una búsqueda real con título, URL y fragmentos. La app asigna los IDs de fuente. |
| **Revisor** | Borrador, afirmaciones, preguntas y fragmentos de evidencia. | Aprobación o correcciones puntuales, con indicación de si falta buscar evidencia. |

El workflow coordina `investigarTemario → planear → investigar cada lección → redactar → revisar → guardar`. En cada lección, el backend comprueba que las citas apunten a fuentes recuperadas para esa unidad. La base de datos lo refuerza: `citations` tiene una clave foránea compuesta `(unit_id, source_id)` hacia `sources`, así que una cita a una fuente de otra unidad falla al insertarse. Si falta evidencia, la unidad vuelve al Investigador. Si requiere una corrección, vuelve al Diseñador. Tras el primer rechazo hay una única corrección compacta, con búsqueda puntual si falta un concepto esencial; tras el segundo, una sola fusión revisada y, si tampoco basta, fallo de esa lección y avance a la siguiente (ver «Continuación tras fallos» al final). Las lecciones de un curso se generan de una en una, en orden, con guardado progresivo. Una FIFO por modelo compartida entre todos los cursos del proceso limita los envíos a cinco intentos por ventana móvil de 60 segundos, incluidos los reintentos. Conservar las unidades ya listas y actualizar por ID al reintentar.

Las respuestas correctas del quiz se guardan en el servidor, en `question_answers`, que el cliente no puede leer. La calificación de opción múltiple se calcula en código. El resultado identifica el objetivo fallado, con el que el Diseñador produce una práctica y el Revisor comprueba su explicación antes de mostrarla. Registrar acciones reales del workflow para la demo en `workflow_events` sin mostrar razonamiento interno del modelo.

### Base de datos

El esquema inicial está en `supabase/migrations/0001_init.sql`. Los cambios posteriores van en migraciones nuevas (`0002_...sql`), no editando la primera, y se reflejan en `packages/contracts/`.

**Modelo de acceso**

- Cada alumno usa una **sesión anónima** de Supabase Auth (`auth.uid()`).
- El navegador (rol `authenticated`) solo puede **leer** sus propios datos. La migración `0002` le quita el permiso de crear cursos que daba `0001`: se crean con `POST /api/courses`.
- Todo lo demás (cursos, generación, calificación, refuerzo, eventos) lo escribe el **servidor** con `SUPABASE_SECRET_KEY`, que se salta RLS. Al escribir con ese cliente, comprobar en código que el curso o la unidad pertenecen al usuario de la sesión.
- `question_answers` tiene RLS activado **sin políticas** y sin privilegios para `anon` ni `authenticated`: solo el servidor la lee. La respuesta correcta y su justificación se devuelven en el resultado del intento, nunca en `GET /api/units/:unitId`.

**Tablas**

| Tabla | Contenido | Quién escribe |
| --- | --- | --- |
| `courses` | Tema, título, resumen, `level`, `lesson_count`, estado, `workflow_run_id`, error. | Servidor |
| `units` | Lecciones del índice: posición, título, objetivo, estado, `lesson_markdown`, `example_markdown`, `exercise` (JSON), `review_notes`, `revision_round`. Se crean al guardar el plan y se actualizan por ID. | Servidor |
| `sources` | Fuentes del Investigador por unidad: `ref` asignado por la app (p. ej. `S1`), título, URL, fragmentos, búsqueda que la produjo. | Servidor |
| `citations` | Afirmación de la lección + fragmento que la respalda, apuntando a una fuente de la misma unidad. | Servidor |
| `questions` / `question_options` | Preguntas del quiz con su objetivo evaluado y sus opciones. | Servidor |
| `question_answers` | Opción correcta y justificación. **Solo servidor.** | Servidor |
| `quiz_attempts` | Una fila por pregunta contestada: opción elegida, `is_correct` y `failed_objective` si falló. | Servidor, tras calificar |
| `reinforcements` | Práctica de refuerzo por alumno, unidad y objetivo fallado (única: reintentar actualiza la misma fila). Tiene estado, contenido, ejercicio y revisión. | Servidor |
| `workflow_events` | Acciones visibles del workflow: agente (`designer`, `researcher`, `reviewer`, `system`), paso (`plan`, `research`, `draft`, `review`, `save`, `retry`, `grade`, `reinforce`, `error`) y un mensaje corto. | Servidor |

### Contratos para trabajar en paralelo

El responsable de backend publica los tipos compartidos al arrancar en `packages/contracts/src/` (`schemas.ts`, `api.ts` y `fixtures/`). Todas las rutas las sirve el backend en AWS bajo `NEXT_PUBLIC_API_URL` y exigen `Authorization: Bearer <token de Supabase>`. Las rutas de esta tabla son el contrato inicial. Si cambia una, actualizar juntos el tipo, el consumidor y el ejemplo de respuesta.

| Ruta | Contrato mínimo | Responsable |
| --- | --- | --- |
| `POST /api/courses` | `{ topic, level? }` → `202` con `{ courseId }`. `level` omitido usa `beginner`. | Backend |
| `GET /api/courses/:courseId` | Título, estado del curso, lista ordenada de unidades con `id`, `title` y `status`, y `events` con la actividad de los agentes. | Backend |
| `GET /api/units/:unitId` | Lección, ejercicio, fuentes y preguntas con sus opciones (sin la respuesta correcta). Incluir en `latestResult` la última respuesta del alumno a cada pregunta y en `reinforcements` sus prácticas con su estado. | Backend, con el contrato de evaluación |
| `POST /api/units/:unitId/quiz-attempts` | `{ answers: [{ questionId, optionId }] }` → puntuación, resultado por pregunta con su objetivo fallado y `reinforcements` con el estado de cada práctica. | Evaluación |

**Estados**

- Unidades y prácticas de refuerzo: `queued`, `generating`, `ready`, `needs_review` y `failed`.
- Cursos: `queued`, `generating`, `ready`, `partial` (hay lecciones aprobadas, pero quedó algún objetivo sin cubrir; el motivo está en `error`) y `failed`.

Los ejemplos válidos del plan, de una lección lista y de un intento fallido viven en `packages/contracts/src/fixtures/` (`plan.json`, `unit-ready.json`, `attempt-failed.json`, entre otros; ver `packages/contracts/README.md`). Esos datos de prueba permiten que la interfaz y la evaluación avancen en paralelo. La entrega se graba con generación y búsqueda reales.

Notas para quien implemente la API, desde el frontend:

- **CORS:** permitir el origen de Vercel, los métodos `GET`, `POST` y `OPTIONS`, y las cabeceras `Authorization` y `Content-Type`.
- **Marcas de cita:** si el texto de la lección incluye marcas `[S1]`, `[S2]`… que coinciden con `sources[].ref`, el frontend las convierte en enlaces a la fuente; una marca que no coincide con ninguna fuente de la unidad se oculta. Vale en la lección, el ejemplo, los ejercicios (enunciado, pistas y solución), el quiz (enunciados, opciones y explicaciones) y las prácticas de refuerzo. Conviene que el Diseñador las use y solo con refs de la unidad.
- **Sondeo:** mientras el curso, una unidad o un refuerzo estén en `queued` o `generating`, el frontend vuelve a pedir el recurso cada 2 s. No hace falta Realtime para la demo.

## Reparto para cuatro personas

Los roles se asignan a personas. Cada persona puede usar su propio asistente de programación. **Backend para José Ángel** es una propuesta. Los otros tres lugares se reparten en el equipo.

| Rol | Arranca con | Entrega verificable |
| --- | --- | --- |
| **1. Backend, datos e integración — José Ángel (sugerido)** | Crear el monorepo, publicar `packages/contracts/` con los fixtures, activar Anonymous sign-ins y aplicar la migración en Supabase, y definir cómo se arranca el workflow. | Sesión anónima, esquema de datos, API de cursos y lecciones, persistencia, despliegue del backend en AWS y del frontend en Vercel. Integra los cambios al flujo completo. Carpetas: `backend/src/http/`, `backend/src/handlers/`, `backend/src/db/`, `backend/infra/`, `packages/contracts/`, `supabase/`. |
| **2. Agentes e investigación** | Probar una llamada estructurada y una búsqueda real de una lección sobre punteros. Compartir la forma del plan y de la lección con Backend y Frontend. | Funciones de Diseñador, Investigador y Revisor conectadas. Genera una lección con evidencia real, maneja una revisión fallida y comparte las funciones para crear y revisar el refuerzo. Carpetas: `backend/src/agents/`, `backend/src/workflows/` (con Backend). |
| **3. Frontend y experiencia de estudio** | Montar la portada de un campo y el visor con los fixtures de `packages/contracts/`. | Entrada por tema, progreso de generación, índice, lecciones, fuentes, formulario del quiz y pantalla de refuerzo. Conecta con la API y comprueba que el recorrido se entienda también en móvil. Carpetas: `frontend/` (`src/app/`, `src/components/`, `src/lib/`). |
| **4. Evaluación, pruebas y entrega** | Definir con Backend el formato del intento y del resultado. Implementar la calificación y el disparador de la práctica con la interfaz que entregue Agentes. | Quiz que guarda el intento y muestra refuerzo tras un error. Ejecuta la prueba de punta a punta, prepara el guion de dos minutos y coordina la grabación. Si el flujo queda listo, toma el panel de Deska. Carpetas: `backend/src/evaluation/`, `backend/src/http/routes/quiz-attempts.ts`, `e2e/`, `deska-panel/`. |

### Orden de integración

1. **Primeros 20–30 minutos.** Asignar una persona a cada rol, compartir el repo, aplicar la migración y publicar `packages/contracts/` con rutas, tipos y un fixture por respuesta. Cada persona puede empezar su parte con este archivo y una rama propia.
2. **Primer recorrido integrado.** Una entrada real crea un curso, el workflow genera una lección con fuente y el navegador la abre. Conectar esto en cuanto cada capa tenga lo mínimo.
3. **Entrega base.** Terminar las lecciones del índice, calificar el quiz y generar el refuerzo. Probar un segundo tema, recargar el curso y comprobar cómo se ve cuando una generación falla.
4. **Primera grabación.** Mostrar un tema escrito desde una sesión nueva, el curso terminado, una fuente y una práctica que aparece tras el error. La actividad del agente debe corresponder a acciones reales registradas en `workflow_events`. Después de grabar esta versión, dedicar el margen al panel y al pulido.

## Cómo empezar cada sesión con un asistente

Copiar este mensaje y completar los corchetes.

```text
Lee AGENTS.md en la raíz del repositorio. Mi rol es [rol] y mi tarea actual es [entregable verificable]. Revisa el estado de la rama, la implementación existente, los contratos en packages/contracts/ y el esquema en supabase/migrations/ antes de editar. Reutiliza los tipos y funciones que ya estén integrados. Trabaja dentro de las carpetas de mi rol. Si dependes de otra parte, identifica el campo o endpoint exacto y avanza con el fixture acordado. Trabaja sobre el flujo de la demo. Al terminar deja el cambio listo para integrar y resume qué funciona, cómo lo probaste y qué dependencia queda pendiente.
```

Para retomar desde otro chat, deja en el PR o en el hilo del equipo **rama y último commit, cambio terminado, comandos o recorrido de prueba y próximo paso**. Los cambios de alcance y contrato se reflejan en este archivo, en `packages/contracts/` y, si tocan datos, en una migración nueva.

## Rúbrica y entrega

Resultado terminado **30**, trabajo real de los agentes **25**, facilidad para el consumidor **20**, originalidad **15**, video y descripción **10**. La parte distintiva de la demo es el refuerzo que aparece dentro del curso a partir del error de un alumno. La entrega oficial pide repo público, video de hasta **2 minutos** visible sin cuenta y una descripción. El video y el código son los materiales que revisa el jurado. [Rúbrica y reglas oficiales](https://deskathon.deska.dev/en-vivo)

**Bono Deska.** Hasta **7 puntos** por el panel y **3 adicionales** por acciones para otros agentes. El índice permite exportar las fichas `ready` con su numeración original. El tipo `DeskaCourse` vive en `packages/contracts/src/deska.ts`. Tanto la web como el panel validan el archivo con `deska-panel/course.js`. Mantener ese módulo independiente del SDK y del DOM. El lector conserva un curso y la selección en `deska.storage`. Sus acciones son `listar_lecciones`, `leer_leccion` y `abrir_leccion`. Las dos últimas reciben `{ numero }`. Con permiso `agent` no se admiten hosts externos. Mostrar el panel en el video y mantener la instalación en el README. [Reglas del bono](https://deskathon.deska.dev/en-vivo) · [Acciones y permisos del panel](https://www.deska.dev/docs/panel-mcp)

## Estado actual y decisiones

Actualizado el viernes 11 de diciembre de 2026. **Entrega: sábado 12 a las 11:00, hora de Mazatlán.** Actualizar esta sección al integrar cada parte.

| Parte | Estado |
| --- | --- |
| Monorepo con npm workspaces | Listo. La raíz fija `typescript@^5` para que ESLint y Next funcionen; `packages/contracts` usa su propio TypeScript 7. `npm run typecheck` pasa en los tres workspaces y `npm test` pasa 118 pruebas (11 del frontend, 7 de ellas de Deska; 100 del backend y 7 de contratos). |
| `packages/contracts/` | Listo: esquemas Zod, tipos, fixtures y pruebas. Guía de uso en `packages/contracts/README.md`. |
| `frontend/` | Listo para integrar: recorrido completo (tema → índice → lección con fuentes → quiz → refuerzo → recarga), usando `@deskathon/contracts`. Sin `NEXT_PUBLIC_API_URL` funciona en modo demo. Estilo «fichero de biblioteca» (ver «Estilo visual»). Tema claro por defecto, con interruptor al modo oscuro. El sondeo sigue tras un fallo pasajero de red o del servidor (ver «Decisiones»). |
| `backend/` · API y workflow | Escritos: crear curso, consultar curso y lección, calificar el quiz, cola local y generación con agentes simulados o reales (`AGENTS=mock` o `AGENTS=real`). Probados el 11 de diciembre contra el proyecto real de Supabase, con sesión anónima y a través de `https://aprendiendo-machin.duckdns.org`: curso, lecciones, quiz, refuerzo y recarga. |
| `backend/` · quiz y refuerzo | Escritos: `POST /api/units/:unitId/quiz-attempts` califica en código, guarda el intento y encola una práctica por objetivo fallado. `GET /api/units/:unitId` devuelve `latestResult` y `reinforcements`. Probado con la base de datos simulada. |
| `backend/` · agentes reales | Planear, investigar, redactar, revisar y reforzar están conectados al workflow. `AGENTS=real` usa los agentes reales; `mock`, los simulados. El recorrido completo con agentes reales se probó contra la API desplegada (11 de diciembre): «Introducción a la fotosíntesis» y «Punteros en C» tardan de 4 a 9 minutos; la lección 1 está lista en unos 2. **Pendiente:** en ambos temas la lección 3 quedó en `needs_review` y por eso se oculta; falta revisar qué rechaza el Revisor. |
| Despliegue del backend | **Cambio de plan: EC2 en lugar de Lambda + SQS.** La API corre con `@hono/node-server` (`src/local.ts`) y la cola en memoria, sin el límite de 15 minutos de Lambda; `backend/src/handlers/`, `backend/infra/` (salvo nginx) y `GENERATION_QUEUE_URL` quedan sin uso. Nginx hace de proxy de `https://aprendiendo-machin.duckdns.org` a `127.0.0.1:8787`, con HTTPS de certbot; su configuración está en `backend/infra/nginx/aprendiendo-machin.conf`. La API corre como servicio de systemd `aprendiendo-backend` (`backend/infra/systemd/aprendiendo-backend.service`): arranca con la máquina y se reinicia si se cae. Tras un `git pull` o un cambio en `backend/.env`: `sudo systemctl restart aprendiendo-backend`; logs con `journalctl -u aprendiendo-backend -f`. `backend/.env` usa `AGENTS=real` y `CORS_ORIGIN` incluye `https://aprendiendo-machin.vercel.app`. |
| Despliegue del frontend | **Vercel:** conectado al repo; despliega `main` y las ramas. El sitio es **https://aprendiendo-machin.vercel.app** y ya tiene `NEXT_PUBLIC_API_URL=https://aprendiendo-machin.duckdns.org` y la clave publishable de Supabase, guardadas como tipo Config. **Pendiente:** `NEXT_PUBLIC_SUPABASE_URL` debe ser la Project URL (`https://<proyecto>.supabase.co`) y volver a desplegar. |
| Supabase | Confirmado en el proyecto real: las migraciones están aplicadas y **Anonymous sign-ins** funciona. |
| Entregables | README con instalación y uso de Deska. Quedan el guion, el video final de hasta 2 minutos y la descripción. El repo ya es público. |
| Pruebas e2e y bono | El lector SDK 8 en `deska-panel/` se carga sin compilación. Se probó la descarga en Edge y las tres acciones en Deska 2.10 con «Try an action» y el ejemplo «Punteros en C». Pendiente probar una tarea supervisada con un agente autenticado. `e2e/` sigue reservado para el recorrido completo. |
| Ampliaciones | Nivel configurable e índice adaptativo implementados en esta rama. Duración configurable, carga de temarios y Classroom siguen pendientes. |

Las secciones anteriores que describen Lambda, API Gateway y SQS reflejan el plan inicial; para el despliegue vale la fila «Despliegue del backend».

**Para empezar:** `npm install` desde la raíz. `npm run typecheck` y `npm test` comprueban los contratos. En `frontend/`, `typecheck` ejecuta `next typegen && tsc --noEmit` para validar también los tipos de rutas.

- **Frontend:** ya depende de `@deskathon/contracts` (con `transpilePackages` en `next.config.ts`). Para conectarlo a la API local, definir `NEXT_PUBLIC_API_URL` y las variables públicas de Supabase en `frontend/.env.local`.
- **Evaluación:** con `attemptRequestFixture` y `answerKeyFixture`, la calificación debe producir los `score` y `results` de `attemptFailedFixture`.
- **Agentes:** usar `planSchema`, `lessonSchema`, `reviewSchema` y `reinforcementSchema` como salidas estructuradas. No agregarles campos opcionales: usar `null`.

**Estilo visual** (frontend; reutilizarlo también en `deska-panel/` para que el bono se vea igual)

- «Fichero de biblioteca», en toda la app (portada incluida): cada curso es un **cajón** azul tinta (`.cajon`), cada lección una **ficha** blanca (`.ficha`) con su número de clasificación (`lib/call-number.ts`: «Punteros en C» → `PC`, sin números de lección visibles) y la **raya roja** de cabecera (`.ficha-cabecera`); cada fuente es una ficha bibliográfica. La preparación del curso se ve en una **barra de carga** al pie de la ventana (`GenerationProgress`, `.barra-carga`): una frase sencilla tomada del último evento (`ACTIVITY_LABEL`), sin agentes, horas ni porcentaje.
- Colores en `frontend/src/app/globals.css` con `light-dark()`: suelo gris acero (`--paper`), fichas (`--surface`), tinta (`--ink`), cajón (`--cajon`), renglones azules (`--renglon`) y **rojo de sello** (`--sello`), el único color de acción: botones (`.btn-sello`), enlaces (`.link`), foco, marcas `[S1]` y borde de la práctica de refuerzo.
- Fuentes con `next/font`: **Literata** (lecciones y titulares, `.heading`), **Atkinson Hyperlegible Next** (interfaz), **Courier Prime** solo para datos de ficha (`.dato`: clasificación, fechas, horas, refs) y **Atkinson Hyperlegible Mono** para el código.
- Los estados son **sellos de goma** (`.sello`, en `StatusBadge`): lo terminado va entintado y lo pendiente en **lápiz** punteado (`.lapiz`). Siempre con texto, nunca solo color. Las mayúsculas solo existen dentro del sello.
- Movimiento: la ficha principal sube del cajón al cargar (`.sube`), el sello se estampa una vez (`.sella`) y el objetivo de la lección se subraya en rojo (`.objetivo`). Todo se detiene con `prefers-reduced-motion` **Parallax** (`.px` + `.px-fondo`/`.px-medio`/`.px-frente`/`.px-sello`/`.px-placa` en `globals.css`): con animaciones nativas ligadas al scroll, en la portada las fichas de atrás y las pestañas se hunden mientras la ficha nueva sale del cajón y el sello se acerca; en el curso, la ficha de la etiqueta sale de su portaetiquetas. Los efectos de scroll van dentro de `@variant ligado-al-scroll` y declaran `--linea` (línea de tiempo) y `--rango` en lugar de `animation-timeline` y `animation-range`: así son nativos donde hay soporte y, donde no (Firefox anterior a 159, Safari anterior a 26), los mueve `lib/scroll-fallback.ts`. Un efecto nuevo se añade también a la lista final `:is(...)` de ese bloque y, si usa una `view-timeline` con nombre, a `NAMED_TIMELINES`. Con movimiento reducido quedan quietos. El texto nunca se mueve con el scroll. La portada es larga: pared de cajones de fondo con parallax (`.pared`), historia fija en pantalla desde 1024px (`.historia`, 400vh) donde una ficha se arma con el scroll (fuentes, renglones, sello «Revisada», ficha de práctica), un hilo rojo que se dibuja de `[S1]` a su fuente (`.respaldo`) y un cierre con fichas que suben (`.cierre`). En la app: cabecera fija con sombra al bajar (`.cabecera`), barra roja de lectura en la lección (`.lectura-progreso`), fichas que entran al aparecer (`.entra`) y transiciones entre páginas con `<ViewTransition>` de React (`components/PageTransition.tsx`, en cada `page.tsx`): los enlaces que avanzan llevan `transitionTypes={["nav-forward"]}` y los que vuelven `["nav-back"]`. Con la cabecera fija, las anclas usan `scroll-mt-24` y lo sticky `top-24`.
- **Símbolo** (`components/Logo.tsx`): libro abierto con separador rojo; en la barra de arriba va junto al nombre, «Aprendiendo Machin» (`SITE_NAME`). `app/icon.svg` es el mismo dibujo simplificado: cambiarlos juntos.
- **Entrada de la portada** (`components/IntroCajon.tsx`, `lib/intro.ts` y `.intro` en `globals.css`): al abrir o recargar `/`, un cajón se abre en 3D, se pasan sus fichas y sale la «Ficha nueva», que es el formulario real. Dura 4.2 s (`--intro-t`) y se salta con clic, tecla, scroll o «Saltar»; no aparece con movimiento reducido, con ancla ni al volver desde un curso. Las pruebas e2e deben pulsar «Saltar» o usar `reducedMotion: "reduce"`.
- **Tus cursos en la portada** (`components/RecentCourses.tsx`, `.pestana` y `.todos` en `globals.css`): las pestañas nacen del borde de la ficha de atrás y nunca salen de su ancho. Según el espacio se ven de una a cuatro; el resto está en «Todos (N)», un `<dialog>` con todos los cursos. El navegador recuerda hasta 200 (`lib/recent-courses.ts`). La «x» quita el curso solo de esa lista local (`forgetCourse`), con «Deshacer» durante 10 s; no llama a la API ni borra nada en Supabase, y el curso vuelve a la lista si se abre por su enlace. El margen del `nav` depende del `inset-x` de esa ficha en `app/page.tsx`: cambiarlos juntos.
- Renglones (`.renglones`) solo detrás de párrafos cortos con `leading-[2.25rem]`, nunca bajo la lectura larga. Radios: 4px controles, 6px fichas, 14px cajón.
- Textos en minúscula de oración y con verbos claros («Generar curso», «Ver la solución»). Los objetivos se muestran como «Al terminar podrás …» si empiezan con un verbo en infinitivo; conviene que el Diseñador los escriba así.
- Ya no existen `.panel`, `.btn-primary`, `.marca`, `--brand`, `--marker` ni el bloque `.estilo-deskathon`: quien tenga ramas con esas clases debe cambiarlas por `.ficha`, `.btn-sello`, `.objetivo`/`.sello` y `--sello`. La dirección y el sistema están documentados en `frontend/DESIGN.md` y `frontend/PRODUCT.md`.
- **Tema claro por defecto.** El oscuro solo se activa con el interruptor (`frontend/src/lib/color-scheme.ts`); no se sigue la preferencia del sistema.

**Decisiones que afectan a todos**

- **Los cursos se crean solo con `POST /api/courses`**, que también los encola. La migración `0002` impide crearlos desde el navegador.
- `GET /api/courses/:courseId` incluye `events`: la barra de carga traduce el último a una frase sencilla.
- **Estado al navegar:** con `cacheComponents`, Next oculta la página anterior en vez de desmontarla y conserva su estado de React. Lo temporal (`pending`, menús, diálogos) se reinicia en la limpieza de un `useLayoutEffect`, como en `TopicForm`; si no, reaparece al volver.
- `GET /api/units/:unitId` incluye `latestResult` para conservar el resultado del quiz al recargar.
- Se puede contestar todo el quiz o solo algunas preguntas. Cada objetivo fallado genera su propia práctica, así que `reinforcements` es una lista.
- `lessonSchema` y `answerKeyFixture` contienen respuestas correctas. El backend debe construir la respuesta de la unidad con `getUnitResponseSchema`, que no las incluye.
- Los fragmentos de las fuentes en los fixtures son textos de ejemplo, no citas literales. No usarlos en la grabación.
- Las prácticas en `needs_review` traen contenido y se muestran con un aviso. Las **lecciones** en `needs_review` no se muestran ni se puede contestar su quiz.
- Todo termina en un estado final. Un trabajo de lección admite 5 entregas sin avanzar y los demás 2 (`MAX_ATTEMPTS` en `queue.ts`); después falla solo esa lección y se avanza; un fallo de planificación sin índice cierra el curso. El curso se finaliza al no quedar lecciones pendientes.
- Una cita inválida (`LessonEvidenceError`) cuenta como una ronda de corrección, igual que un rechazo del Revisor.
- **Solo se publican las lecciones aprobadas por el Revisor.** Las fichas y enlaces del índice solo aparecen si `status === "ready"`; una lección en `needs_review` queda oculta; la API no devuelve su contenido y su quiz responde `409 unit_not_ready`. La regla está en `isReadable` (`backend/src/db/repositories/units.ts`) y `canOpenUnit` (`frontend/src/components/CourseIndex.tsx`).
- **Índice adaptativo:** `lessonCount` es `null` antes del plan y después coincide con `units.length`; `initialLessonCount` conserva el tamaño original aunque una fusión reduzca el índice. `save_course_plan` (migración `0003`) guarda metadatos y unidades en una transacción; el primer índice gana y se conserva al reintentar. La cola local deduplica trabajos pendientes o en curso.
- **Estudiar mientras se genera:** las fichas aprobadas aparecen por sondeo y el botón «Empezar» abre la primera disponible. La barra de carga es general y no hay numeración ni contadores basados en el índice.
- **Generación secuencial:** una anterior `ready` o `failed` permite avanzar; cualquier anterior pendiente bloquea. `advanceCourse` encola la primera no terminal. Agotar el rescate falla solo esa unidad y la siguiente se intenta por separado, también tras un reinicio.
- **Refuerzo:** hay una sola práctica por alumno, unidad y objetivo. Repetir el mismo error devuelve la que ya existe; solo se vuelve a generar si quedó en `failed`. El Revisor tiene una ronda de corrección y no se buscan fuentes nuevas.
- Si la lección está en `needs_review`, su práctica también queda en `needs_review` aunque el Revisor la apruebe, porque se revisa contra esa lección.
- Si la cola falla al pedir la práctica, el alumno recibe su calificación y la práctica aparece en `failed`.
- Los errores técnicos se quedan en la consola del servidor; el alumno ve un mensaje corto.
- **Sondeo tolerante a fallos** (`frontend/src/lib/use-polled-resource.ts`): si una consulta falla sin conexión, con 408, 429 o 5xx (p. ej. un 502 de nginx mientras la API reinicia), el frontend conserva lo que ya mostraba, avisa con «Se perdió la conexión con el servidor» (`ReconnectNotice`) y reintenta con espera creciente de 4 s a 15 s. Un 401 o 404 no se reintenta. Al volver a responder, el aviso desaparece solo.

**Probar el backend en local**

1. Aplicar las migraciones de `0001` a `0006`, y activar **Anonymous sign-ins** en Supabase.
2. Copiar `backend/.env.example` a `backend/.env` y completar `SUPABASE_URL` y `SUPABASE_SECRET_KEY`.
3. `npm run dev -w backend` arranca la API y el worker en `http://localhost:8787`. `GET /health` comprueba que responde.
4. En `frontend/.env.local`, definir `NEXT_PUBLIC_API_URL=http://localhost:8787` y las dos variables públicas de Supabase; luego `npm run dev -w frontend`.

La cola local vive en memoria. Al reiniciar, la API retoma los cursos y las prácticas que esa misma máquina dejó a medias.

**Siguiente para cada rol**

- **Agentes:** `investigarTemario({ topic, level? })` recupera fuentes antes del índice. `planearCurso({ topic, level?, sources })` usa `planSchema` y decide entre 1 y 20 unidades; ya no recibe `lessonCount` ni exporta `CoursePlanError`. Ambas funciones se conectan a `createRealAgents()`. `generarRefuerzo`, `redactarRefuerzo` y `revisarRefuerzo` reutilizan los contratos compartidos; la firma y ejemplos están en `backend/src/agents/README.md`. `mergeResearch` ya se usa en producción desde `examples/lesson-flow.ts`: conviene moverla fuera de `examples/` sin cambiar su comportamiento.
- **Evaluación:** la ruta del quiz ya existe (`backend/src/http/routes/quiz-attempts.ts`, con `backend/src/evaluation/`). Sigue probar el recorrido real con «Punteros en C» y un segundo tema, y preparar el guion y la grabación.
- **Backend:** integrar `fix/backend` en `main` (nginx, servicio de systemd y generación secuencial). La API ya corre en la EC2 y `https://aprendiendo-machin.duckdns.org/health` responde 200. Falta corregir `NEXT_PUBLIC_SUPABASE_URL` en Vercel y redesplegar.
- **Frontend:** recorrer la demo en https://aprendiendo-machin.vercel.app, también en móvil, cuando Vercel tenga la URL correcta de Supabase. Hecho: el sondeo sobrevive a fallos pasajeros, `typecheck` es `next typegen && tsc --noEmit` y las marcas `[S1]` se enlazan o se ocultan.

## Contexto actualizado de Agentes e investigación

Este apartado actualiza el estado anterior del módulo y sustituye la elección de
modelo indicada antes en este documento: por decisión del equipo, los agentes
usan **GPT-5 mini** (`openai/gpt-5-mini`) mediante AI Gateway. La constante está
en `backend/src/agents/model.ts`; no volver a GPT-5.4 mini al integrar cambios.

- Rama de trabajo: `feat/agents-research`, creada desde `main` en `6bb2a4d`.
- El workspace `backend/` reúne los agentes, la API y el workflow. La integración está
  en `backend/src/workflows/`: `agents.ts` conecta estas funciones y `generate-course.ts`
  coordina la investigación, la corrección y el guardado con los IDs y refs originales.
- `backend/src/agents/index.ts` exporta `investigarLeccion`, `redactarLeccion` y
  `revisarLeccion`. Se reutilizan `Lesson`, `Review` y los esquemas compartidos
  de `@deskathon/contracts` sin modificar los contratos públicos.
- El Investigador fuerza `gateway.tools.parallelSearch()` y conserva títulos,
  URLs, fragmentos, consulta e IDs de búsqueda de la respuesta nativa. La app
  asigna los UUID y las refs `S1`, `S2`, etc.; Backend debe conservarlos al guardar.
- El Diseñador usa `generateText` con un esquema derivado de `lessonSchema`:
  el modelo selecciona `sourceRef` y un `excerptId` permitido para esa fuente,
  y la app copia el pasaje original a `excerpt` antes de validar `Lesson`.
  Así se conservan citas literales sin pedir al modelo que transcriba los
  fragmentos. Comprueba también los marcadores. La lección incluye las
  respuestas correctas del quiz y es exclusiva del servidor.
- El Revisor compara las afirmaciones, el ejemplo, el ejercicio y el quiz contra
  los fragmentos. Devuelve `Review`; una revisión contradictoria o una cita
  inválida no puede producir aprobación. Backend coordina la ronda de corrección
  y deja `needs_review` si no obtiene aprobación.
- Todas las instalaciones y ejecuciones se hacen con `shell.nix` (Node.js 24 y
  npm): `nix develop -f shell.nix`, seguido de `npm ci`,
  `npm exec -w frontend -- next typegen`, `npm run typecheck` y `npm test`.
  La generación de tipos de rutas es necesaria en una instalación nueva del frontend.
  La última batería verificada contiene 20 pruebas de agentes y
  6 de contratos, todas aprobadas con respuestas simuladas.
- `backend/.env` contiene la credencial local; ya está ignorado por la regla
  `.env` y no está versionado. No imprimir ni agregar la clave a commits.
- La credencial configurada ya permite las llamadas reales de AI Gateway.
  Se verificaron Parallel Search, generación y revisión con `openai/gpt-5-mini`,
  incluida la detección de una afirmación sin respaldo. Ver el resultado al final.
- Para reanudar la prueba, ejecutar desde la raíz:
  `nix develop -f shell.nix -c npm run agents:demo -w backend` y después
  `nix develop -f shell.nix -c npm run agents:check-review -w backend`.
  El segundo comando inserta la afirmación falsa de que todo puntero ocupa
  128 bytes, conservando una cita literal, y exige que el Revisor identifique ese error.
- El artefacto local se guarda en `/tmp/deskathon-agents/pointers.json`; contiene
  respuestas del quiz y no debe exponerse al navegador. Los detalles están en
  `backend/src/agents/README.md`.
- El usuario autorizó integrar `origin/main` (`8e0cfac`, con el frontend del
  equipo) mediante merge en `feat/agents-research`, conservando el historial y
  los cambios de agentes. Resolver el lockfile con npm dentro de Nix para incluir
  las dependencias de frontend, backend y contratos. La rama local `main`
  permanece en `6bb2a4d`; esta integración no modifica `main` ni publica cambios.
- La configuración de seguimiento se limita a `feat/agents-research`: remoto
  `origin`, rama de origen `main` y estrategia merge (`rebase=false`). Así,
  `git pull origin` actualiza esta rama de trabajo. No modificar la configuración
  global de Git; futuros cambios concurrentes aún pueden requerir resolver conflictos.

### Validación real de una lección de Punteros en C

- `agents:demo` terminó con código 0, `status=ready`, `revisionRound=1` y
  `review.approved=true`. La lección contiene un ejemplo, un ejercicio, dos
  preguntas de quiz y siete citas, respaldadas por cinco fuentes de GNU.
- Búsqueda de esa ejecución: `search_2efecd7be607422224efe7747f9b7d77`.
  Las fuentes incluyen las secciones Pointer Dereference, Pointers, Pointers
  and Arrays y Address of Data del GNU C Language Manual, además de The GNU C
  Reference Manual. Los títulos, URLs y fragmentos completos están en el artefacto local.
- `agents:check-review` terminó con código 0. El Revisor real devolvió
  `approved=false` e identificó explícitamente como falsa y sin respaldo la
  afirmación de que todos los punteros ocupan 128 bytes. El fragmento vinculado
  era literal: el rechazo comprueba la relación semántica, además de la procedencia.
- El ejemplo se compiló con GCC 16.2.0 y
  `-std=c17 -Wall -Wextra -Werror -pedantic`. Su ejecución produjo
  `antes: a = 5` y `después: a = 10`, como se esperaba.
- Artefactos locales privados (no versionar):
  `/tmp/deskathon-agents/pointers.json`,
  `/tmp/deskathon-agents/pointers-unsupported-review.json`,
  `/tmp/deskathon-agents/pointers-example.c` y
  `/tmp/deskathon-agents/pointers-example-check.json`.
- El ejemplo ahora guarda resultados al completar cada paso y aplica como
  máximo una ronda de corrección. Si falta evidencia, `mergeResearch` conserva
  las fuentes originales, sus UUID y refs, deduplica URLs y agrega los nuevos
  fragmentos. Backend debe usar la misma política al integrarlo con la cola y Supabase.
- Una ejecución aprobada no obliga al modelo a aprobar las siguientes:
  si la revisión sigue fallando tras la ronda permitida, se conserva `needs_review`.
- Para el worker de AWS: cada llamada admite 120 s y un reintento, y una unidad con
  corrección hace hasta seis llamadas. El peor caso supera los 15 minutos de Lambda,
  así que el worker debe pasar un `abortSignal` con un límite total.

### Planificador y práctica de refuerzo integrables

- Rama: `feat/agents-plan-reinforcement`, creada desde `origin/main` en `7e73e07`,
  con el árbol limpio. Los commits son locales; el usuario se encarga del push.
- `planearCurso({ topic, level, lessonCount })` devuelve el `Plan` compartido con
  exactamente el número pedido (1–20), títulos distintos y objetivos específicos
  ordenados por prerrequisitos. Se valida también que cada unidad se pueda entregar
  a los agentes de lecciones. `CoursePlanError` expone `expected` y `actual` si la
  cantidad es incorrecta. El workflow reintenta y termina en `failed` al agotar intentos.
- `createRealAgents().planear` ya llama al planificador real con `AGENTS=real`.
  El modo `mock` continúa disponible para pruebas sin claves ni red.
- Nuevas exportaciones: `generarRefuerzo`, `redactarRefuerzo` y `revisarRefuerzo`,
  con `ReinforcementInput` y `ReinforcementResult`. La firma recibe
  `failedObjective`, `selectedOption` (texto), `approvedLesson` (Markdown,
  ejemplo y ejercicio) y `sources` (`Source[]` de la misma unidad). No requiere
  respuestas del quiz ni metadatos de búsqueda. Evaluación carga y verifica esa
  información en el servidor; no se acepta la lección del navegador como evidencia.
- `generarRefuerzo` hace una redacción y una revisión, y devuelve
  `{ reinforcement, review }`, incluidos borradores rechazados y correcciones.
  Está conectado como `createRealAgents().reforzar`; el mock tiene su equivalente
  explícitamente simulado. No califica ni guarda intentos: eso lo hace la ruta del quiz.
- El Revisor comprueba el objetivo, la confusión, la solución y el respaldo en
  la lección o sus fragmentos. Reutiliza `reviewSchema` y la protección contra
  aprobaciones contradictorias. `target=lesson` señala título/contenido del refuerzo;
  `exercise` señala enunciado, pistas o solución; `citations` señala fuentes.
- La ruta, la cola y la persistencia ya están conectadas en `workflows/generate-reinforcement.ts`, con una ronda de
  corrección antes de `needs_review` si hace falta. La firma, el ejemplo completo
  de entrada/salida sintético y el manejo de rechazos están en
  `backend/src/agents/README.md` y `examples/reinforcement-fixture.ts` dentro del módulo.
- Validación real con `openai/gpt-5-mini`: `agents:plans` devolvió tres unidades
  pertinentes para cada tema. Punteros en C: 6814 ms (tipos/declaración → & y * →
  arrays); Probabilidad condicional: 5653 ms (definición → probabilidad total y
  Bayes → independencia y procesos secuenciales). Los objetivos se inspeccionaron.
- `agents:reinforcement` reutilizó la lección aprobada y sus cinco fuentes reales
  de GNU. Generación y revisión aprobada: 18401 ms. Revisión del caso negativo:
  8735 ms; rechazó e identificó explícitamente la afirmación sin respaldo sobre
  punteros de 128 bytes, aunque usaba una ref real. La solución C se compiló con
  GCC 16.2.0 y `-std=c17 -Wall -Wextra -Werror -pedantic`; imprimió
  `antes: n = 7` y `después: n = 21`.
- Artefactos privados (0600), fuera de Git: `/tmp/deskathon-agents/plans.json`,
  `/tmp/deskathon-agents/reinforcement.json` y
  `/tmp/deskathon-agents/reinforcement-example-check.json`. Los comandos nuevos son
  `nix develop -f shell.nix -c npm run agents:plans -w backend` y
  `nix develop -f shell.nix -c npm run agents:reinforcement -w backend`.
  En un clon nuevo, generar primero la lección con `agents:demo` para el segundo.
- Pasaron el typecheck de los tres workspaces y 53 pruebas (33 de agentes,
  14 de integración/backend y 6 de contratos), tras `npm ci` y
  `npm exec -w frontend -- next typegen` dentro de `shell.nix`.


### Índices adaptativos y nivel — contexto vigente

Este apartado sustituye las firmas históricas con `lessonCount` de las validaciones anteriores.

- Rama `feat/adaptive-course-outline`, desde `origin/main` en `3e7f2aa`; se revisó el árbol limpio antes de empezar. Los commits son locales; el usuario hace el push.
- Ya existían los tres niveles, su propagación por lección, la generación secuencial, el quiz, el refuerzo y el sondeo tolerante a fallos. Se conservaron esas funciones.
- `POST /api/courses` acepta `{ topic, level? }`, valida el enum y guarda el nivel. La portada ofrece los tres niveles con Principiante seleccionado; muestra el total solo al existir el índice. El nivel se elige con tres opciones a la vista (`input[name=level]` de tipo radio, clase `.nivel`), al lado del texto de introducción; la barra del tema y el botón comparten renglón.
- Nueva exportación `investigarTemario`: reutiliza el adaptador de Parallel Search y sus resultados nativos. Busca temarios, conceptos y prerrequisitos según tema y nivel. El Diseñador recibe los fragmentos y decide el índice (1–20), sin cantidad exacta de entrada.
- `planCourse` no replantea un curso con unidades existentes. Guarda por RPC y encola las unidades reales en secuencia, conservando el nivel para investigación, redacción y revisión.
- **Antes del deploy:** detener el worker anterior, aplicar `supabase/migrations/0003_adaptive_course_outline.sql`, desplegar el código nuevo y reiniciar el backend. Es necesario coordinar ese cambio porque los cursos sin índice pasan a tener `lesson_count=null`. No se aplicó la migración al proyecto remoto durante esta tarea.
- La migración conserva filas e IDs de unidades, intentos y refuerzos, ajusta el total de cursos anteriores al índice existente y usa un bloqueo por curso para guardar título, resumen, total y unidades en una sola transacción. Un reintento o un escritor concurrente no mezcla índices. La función solo puede ejecutarla `service_role`.
- El demo conserva la clave `aprendiendo:demo:v2`. Los cursos nuevos guardan `outline` y una versión de fixture; los anteriores siguen usando los fixtures legados con sus preguntas e intentos. Los datos simulados cubren los tres niveles y cantidades de 1/6 unidades.
- `npm run typecheck` pasó en todos los workspaces y `npm test` pasó 78 pruebas. El test de PostgreSQL desechable comprobó migración, 1/6 unidades, rollback, permisos, datos anteriores y dos escritores concurrentes:
  `nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/adaptive-course-outline.sh`.
- Se probaron los agentes reales con la clave del servidor: «Operador de dirección en C» en Principiante y «Probabilidad y estadística» en Intermedio. El último plan eligió 5 y 13 unidades respectivamente; el número puede variar entre ejecuciones. Cada búsqueda recuperó cinco fuentes. Se revisaron tema, objetivos y progresión. El índice amplio cubrió probabilidad condicional, variables, distribuciones, inferencia y modelos estadísticos.
- Informe privado de esa validación: `/tmp/deskathon-agents/adaptive-plans.json`, con fragmentos, IDs de búsqueda y tiempos. Las búsquedas tardaron 30898/26136 ms; una revisión de los índices con esa misma evidencia tardó 14732/20719 ms. No se generaron ni guardaron cursos nuevos en el despliegue durante esta prueba.
- Firefox headless comprobó los tres niveles, envío al demo, índices de 1/6 unidades y recarga, con viewports CSS reales de 1440/768/390 px, sin desbordamiento horizontal ni errores de navegador. Capturas e informe en `/tmp/deskathon-adaptive-outline/`. La prueba reproducible está en `frontend/scripts/check-outline.mjs`; ver `frontend/scripts/README.md`.

### Limitador compartido de AI Gateway

- Rama `feat/ai-gateway-rate-limit`, creada con el árbol limpio desde `origin/main` en `7ff179e`, después de actualizar las referencias. Los commits son locales; no se hace push ni se modifica el despliegue de AWS.
- `backend/src/agents/rate-limit.ts` contiene `ModelRequestLimiter` y el singleton `gatewayRequestLimiter`. Una FIFO por ID de modelo admite hasta cinco inicios en una ventana móvil de 60 s, compartidos entre todos los cursos del proceso. Cuenta también los reintentos y aprovecha cada cupo al liberarse, sin esperar lotes ni respuestas de otras llamadas.
- `agentSettings` conecta el limitador en `doGenerate` para todas las llamadas actuales a `generateText`, incluida la búsqueda nativa con Parallel Search. La inyección explícita de modelos sigue disponible para las pruebas sin red.
- Se revisó AI SDK 7.1.4 instalado: sus reintentos se ejecutan fuera de `doGenerate` y su cálculo de espera descarta ciertos `Retry-After` de 60 s o más. Ahora `maxRetries=0`; el limitador hace hasta tres reintentos tras un 429, reencolándolos y contando cada inicio. Otros errores transitorios conservan un reintento.
- Un 429 pausa los nuevos envíos de su modelo según `Retry-After`, en segundos o fecha HTTP, también si las cabeceras están en `cause`. Sin cabecera válida aplica backoff de 2/4/8 s; el último fallo también pausa al resto de cursos (16 s si no hay cabecera). Un error agotado vuelve al workflow, que conserva sus dos entregas por trabajo y el cierre en `failed`.
- El timeout de 120 s empieza al enviar cada intento; esperar cupo no lo consume. El `abortSignal` del llamador puede cancelar la espera. Cada entrada conserva su contexto asíncrono para no atribuir los registros a otro curso al dispararse un timer.
- Se mantienen el plan previo a las lecciones, la investigación previa al borrador, la revisión posterior, la generación secuencial dentro de cada curso y el guardado progresivo. Los cursos independientes comparten los tres trabajos concurrentes que permite la cola actual.
- La configuración versionada de AWS es EC2 con un solo proceso Node (`src/local.ts`) para API y cola, ejecutado por `backend/infra/systemd/aprendiendo-backend.service`. El limitador vive en RAM y no coordina varias réplicas, procesos, reinicios ni consumidores externos de la misma cuenta. La consulta SSH de solo lectura no pudo verificar el host por faltar una clave de host conocida; queda pendiente confirmar el proceso realmente desplegado.
- Pasaron las **86 pruebas del backend** y `npm run typecheck -w backend`, dentro de `shell.nix`. Los relojes simulados cubren cinco inicios juntos, sexto en espera, 12 llamadas FIFO, cupos individuales, cuotas por modelo, cursos concurrentes, Retry-After de 90 s y fecha HTTP, backoff sin cabecera o inválida, cancelación, timeout tras esperar más de 120 s, contexto asíncrono y cierre al agotar reintentos. Un 503 espera su backoff fuera de la FIFO y permite iniciar otras llamadas listas.
- La validación en vivo se reproduce con `nix develop -f shell.nix -c npm run agents:concurrent -w backend`. Usa la clave del servidor y dos cursos simultáneos con los agentes, cola y workflow reales, pero repositorios de prueba en memoria. Guarda checkpoints y resultados privados (0600) en `/tmp/deskathon-agents/concurrent-courses.json`; no escribe en Supabase ni llama al backend desplegado.
- Validación real final: los cursos «Qué elemento químico representa H en la tabla periódica» y «Qué elemento químico representa O en la tabla periódica» terminaron en `ready`, con 1 y 4 lecciones. Duraron 271921 ms y 511806 ms desde el inicio compartido. Se registraron 28 intentos, incluidos tres HTTP 429 recuperados; el máximo fue cinco inicios por ventana móvil. Se conservaron las lecciones ya guardadas mientras las siguientes seguían generándose.
- El informe usa `timestampSource=limiter-admission`: registra la misma marca que consume el cupo, antes de los awaits del SDK. Durante el desarrollo se corrigió una medición posterior en middleware que podía aparentar seis inicios por una diferencia de 1 ms en el borde de la ventana. La prueba final completó todas sus aserciones con código 0.
- No hay migración nueva ni cambios de rutas, modelos, contratos o frontend. Las claves siguen siendo exclusivas del servidor y no se imprimen.

### Generación autónoma y secuencial — contexto vigente

Sustituye lo anterior sobre rondas y lecciones en `needs_review`. Rama `feat/generacion-autonoma`, desde `main` en `24a5bdc`.

- **Antes del deploy:** aplicar `supabase/migrations/0004_autonomous_generation.sql` y después desplegar y reiniciar el backend. El backend anterior funciona con la migración aplicada; el nuevo no funciona sin ella. No se aplicó al proyecto remoto.
- **Progreso persistente:** cada paso de una lección (buscar, redactar, revisar, publicar) se guarda en `unit_drafts`. Un 429, un fallo o un reinicio repiten solo el paso pendiente con las mismas fuentes y borrador, y no gastan correcciones. La tabla contiene las respuestas del quiz: es solo del servidor, como `question_answers`.
- **Ante un rechazo** (`afterRejection` en `backend/src/workflows/lesson-state.ts`): borrador inicial y una sola corrección (compacta si hay fuentes suficientes, o con investigación puntual si falta evidencia); después, una sola fusión revisada con la siguiente unidad en cola y, si falla, cierre. `NoEvidenceError` (la búsqueda funcionó, pero sin fuentes) sigue ese camino; un error técnico vuelve a la cola, que espera 30 s, 1, 2 y 4 min.
- **Fusión:** la lección conserva su posición e ID, `units.objectives` guarda ambos objetivos y la absorbida se borra. El total baja y las posteriores se recorren en la misma transacción (`publish_lesson`).
- **Cierre:** `close_course` guarda en `courses.error` el objetivo sin cubrir y deja las lecciones posteriores en `failed`. Un curso solo es `ready` si las aprobadas cubren `courses.plan_objectives`.
- **Cursos anteriores:** al arrancar, `reopen_rejected_courses` retoma los que tienen lecciones en `needs_review`, solo los de esa máquina (prefijo de `workflow_run_id`). Esto consume cupo de AI Gateway en el primer arranque tras el deploy.
- **Contrato:** cada elemento de `corrections` en `reviewSchema` lleva ahora `excerpt` (fragmento literal que falla, o `null`). Las rutas de la API no cambian. Las **prácticas** de refuerzo sí pueden seguir terminando en `needs_review`.
- **Frontend:** solo renderiza fichas y enlaces de lecciones `ready`. El sondeo agrega cada ficha aprobada. Al cerrar un curso parcial mantiene las aprobadas y muestra el objetivo sin cubrir, sin fichas de lecciones fallidas ni pendientes.
- Pruebas: `backend/test/autonomous-generation.test.ts` interrumpe el proceso tras cada escritura y lo reinicia. Las funciones SQL se comprueban con `nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/autonomous-generation.sh`. No se probó todavía con los modelos reales.


### Primera lección y recuperación editorial — contexto vigente

- Rama `feat/approved-lessons-recovery`, creada desde `origin/main` en `b608562`. Commits locales; sin push ni despliegue.
- **Migración nueva:** aplicar `0005_first_lesson_evidence.sql` después de `0004` antes de usar este backend. No se aplicó remotamente. `course_research` conserva la búsqueda inicial durante reintentos/reinicios del planificador; es solo del servidor, con RLS y sin permisos del navegador.
- La búsqueda inicial recupera también explicaciones y ejemplos de los conceptos de entrada. El planificador selecciona fragmentos en **su misma llamada** con `firstLessonEvidence` (objeto o `null`, esquema interno): objetivo exacto, cobertura completa y pares `sourceRef`/`excerptIndex`. La app comprueba procedencia de todos los pasajes y conserva IDs, refs y metadatos; si falta cobertura o hay refs/índices inválidos, hace la búsqueda específica.
- `save_course_plan_with_evidence` guarda índice, total y checkpoint de la primera lección en una transacción. Solo la primera reutiliza esa evidencia. El primer índice gana también en un reintento. Las rutas y los esquemas públicos de `packages/contracts` no cambian.
- La única corrección compacta o investiga; después del segundo rechazo se descarta el borrador antes de redactar la fusión. Una fusión tiene un solo borrador y una revisión editorial; 429, timeouts y reinicios conservan ese paso. No se encola un trabajo para la unidad absorbida.
- Pruebas verificadas: **113 backend y 14 frontend**, typecheck de ambos y PostgreSQL local desechable (migraciones, permisos, publicación/fusión atómica, rollback del índice y la evidencia, cierre y reapertura). Los casos interrumpen cada escritura de la lección y de la fusión, y comprueban recuperación de búsqueda inicial, 429 y timeout sin gastar intentos editoriales.
- Medición **totalmente simulada**, no latencia real de AI Gateway: modelo de 1000 ms por llamada, persistencia sin latencia y limitador real de 5 inicios/60 s. Con reutilización: **4 llamadas, 4000 ms modelo, 0 ms FIFO, primera ready a 4000 ms**. Sin reutilización y sin cupos previos: **5 llamadas, 5000 ms modelo, 0 ms FIFO, ready a 5000 ms**. Con un cupo consumido por otra petición en t=0: reutilizar mantiene 4000/0/4000 ms; sin reutilizar da **5000 ms modelo + 56000 ms FIFO = 61000 ms**. No predice tiempos de producción. Reproducir con `nix develop -f shell.nix -c node --import tsx --test backend/test/first-lesson-latency.test.ts`.
- Navegador: `frontend/scripts/check-approved-lessons.mjs` comprueba fichas aprobadas, aparición por sondeo, orden, recarga y viewports 1440/390 px en demo local; capturas e informe en `/tmp/deskathon-approved-lessons/`. Instrucciones en `frontend/scripts/README.md`.


### Rescate del objetivo esencial — contexto vigente

- Rama `fix/rescue-essential-lesson`, desde `origin/main` en `a04d8ea`. Trabajo local, sin push ni despliegue.
- Planificador, Diseñador y Revisor comparten el criterio de `backend/src/agents/prompts/objective.ts`: el objetivo describe una habilidad demostrable; cantidades, escenarios y formatos accesorios pertenecen a la actividad. En índices existentes no se cambian títulos, objetivos, IDs ni posiciones para hacerlos pasar. La corrección puede reducir requisitos accesorios, pero nunca omitir una parte esencial ni inventar cifras o mecánicas.
- La única corrección usa siempre la versión compacta. `needsMoreEvidence` pide una búsqueda puntual solo si falta un concepto indispensable; después se redacta con todas las fuentes disponibles. Una búsqueda vacía o repetida conserva fragmentos, UUID, refs, borrador y observaciones. Si la versión compacta se aprueba, se publica `ready` y se encola la siguiente sin intervención.
- Los checkpoints anteriores que quedaron en `phase=write` con `round>0` se retoman como `compact`, manteniendo el paso pendiente y el contador. No cambia el presupuesto de una corrección y una sola fusión, ni el limitador. Un 429, timeout o reinicio no cuenta como rechazo editorial.
- Los mensajes de cierre distinguen **Falta evidencia indispensable**, **Citas inválidas** y **Rechazo editorial**, con el detalle de la revisión guardada. Se registra el motivo en `courses.error`, el error de la unidad y `workflow_events`. Los errores técnicos conservan su mensaje propio. Tener más fuentes no equivale a cubrir el objetivo.
- Sin migraciones nuevas ni cambios de rutas o esquemas públicos. No se reabrieron cursos cerrados ni se llamó al backend desplegado.
- `backend/test/essential-lesson-rescue.test.ts` tiene siete casos con respuestas de modelo simuladas, validaciones reales de redacción/revisión, cola real y repositorios en memoria. Reproduce seis lecciones con la primera aprobada: rescata la segunda tras búsqueda vacía o repetida y comprueba que las 3–6 solo arrancan después de publicarla. El caso sin evidencia esencial para el oro permanece parcial con una sola aprobada, incluso después de recuperar tres fuentes nuevas para la fusión. También cubre checkpoints anteriores, reinicio/429 y motivos por citas o contenido.
- Verificación: `nix develop -f shell.nix -c npm test` pasa **143 pruebas: 122 backend, 14 frontend y 7 contratos**. `nix develop -f shell.nix -c npm run typecheck` pasa en los tres workspaces. No se hizo una validación semántica con modelos reales durante esta tarea.


### Continuación tras fallos — contexto vigente

Esta sección sustituye las reglas históricas de cierre anticipado y presentación parcial descritas arriba.

- Rama `feat/continue-after-lesson-failure`, desde `fix/rescue-essential-lesson` en `f004a5b`: sus cambios aún no estaban integrados en `origin/main` (`fb2d631`). Trabajo local, sin push ni despliegue; `main` permanece intacto.
- Aplicar **`0006_continue_after_lesson_failure.sql` después de 0005 antes de desplegar este backend**. `publish_lesson` admite predecesoras `ready`/`failed` y bloquea las pendientes; conserva la transacción de publicación/fusión y los permisos solo servidor. `fail_lesson` guarda únicamente el fallo actual y su motivo bajo el mismo bloqueo de curso. No sobrescribe estados terminales ni cursos cerrados.
- Se mantiene una corrección compacta y un intento de fusión revisada, con búsqueda puntual si falta evidencia esencial y conservación de fragmentos previos. Si se agotan, solo la unidad actual queda `failed`. La candidata a fusión rechazada conserva posición, objetivo y estado pendiente. Una fusión aprobada sigue cubriendo ambos objetivos atómicamente.
- `advanceCourse` y la validación del trabajo seleccionan la primera unidad no terminal, saltando `ready` y `failed`. Al arrancar se retoman solo cursos abiertos; un reinicio entre fallo y encolado continúa sin repetir los trabajos terminados. Los reintentos técnicos y el limitador no cambian. Un 429 no gasta un rechazo editorial.
- `uncoveredObjectives` lleva a investigación, redacción y revisión los objetivos anteriores fallidos. Solo se explica el requisito previo pertinente y respaldado; si no puede enseñarse una parte esencial, falla esa unidad y se continúa. Los motivos y objetivos quedan en las unidades y el error agregado del curso para diagnóstico.
- El curso termina cuando ya no hay unidades pendientes: `ready` si se cubren los objetivos originales, `partial` si hay aprobadas y faltantes, `failed` si ninguna se aprueba. Los cursos históricos cerrados permanecen estables; ya no se invoca la reapertura automática.
- `GET /api/courses/:id` agrega `initialLessonCount` (nullable), derivado de `plan_objectives` persistido; `lessonCount` conserva el tamaño actual. El alumno ve «Preparando el plan del curso», luego «El plan inicial contempla hasta N lecciones», actividad general y solo fichas `ready`. Al terminar ve título, cantidad disponible y «Empezar», sin números de lección, ratios, estados completo/parcial ni objetivos faltantes. Sin aprobadas: «No pudimos generar un curso sobre este tema». La navegación salta huecos; Deska conserva posiciones internas sin mostrarlas como numeración.
- Verificado: **129 pruebas backend, 21 frontend y 7 contratos**, typecheck de los tres workspaces y ESLint frontend. `backend/test/continue-generation.test.ts` cubre ambos índices de seis → cinco disponibles (fallo de la segunda y fusión aprobada), el reinicio tras el fallo y las dependencias sin evidencia. Las respuestas del modelo y las búsquedas son simuladas.
- PostgreSQL local desechable: `nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/continue-generation.sh`; verifica migraciones 0001–0006, permisos, orden tras fallo, bloqueo por pendientes, fusión atómica e históricos estables. No se conectó a Supabase remoto.
- Firefox headless en demo local: `frontend/scripts/check-approved-lessons.mjs`, capturas a 1440/768/390 px, sondeo, orden, recarga, encabezados y navegación sin numeración. Sin errores del navegador ni desbordamiento. La equivalencia final de cinco fichas se comprueba además renderizando los componentes reales con ambos estados internos. No se midió latencia real de AI Gateway en esta tarea.
