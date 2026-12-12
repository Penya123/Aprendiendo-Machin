# Agentes e investigación

Módulo exclusivo del servidor. Reutiliza `Plan`, `Lesson`, `Review`, `Reinforcement`, `Source` y los esquemas
de `@deskathon/contracts`; no modifica los contratos de la API.

Desde la raíz, todas las instalaciones y comprobaciones se ejecutan con Nix:

```bash
nix develop -f shell.nix
npm ci
npm exec -w frontend -- next typegen
npm run typecheck
npm test
```

El entorno proporciona Node.js 24 y npm. La API y el workflow del mismo workspace
usan estas funciones desde `backend/src/workflows/agents.ts`.

## Cuota compartida de AI Gateway

`agentSettings` envuelve el modelo de producción con `rateLimitedModel`. Todas las
llamadas actuales usan `generateText` y pasan por ese punto: investigación del
temario y de lecciones (incluida Parallel Search), plan, redacción, revisión y refuerzo.
El middleware limita `doGenerate`; no se usa streaming en este backend.

`gatewayRequestLimiter` es un singleton del proceso con una FIFO independiente
por `model.modelId`. Guarda la hora de inicio de cada intento en una ventana móvil
de 60 segundos, con un máximo de cinco. Puede iniciar cinco sin esperar sus
respuestas. Cuando vence una sola marca de inicio, usa ese cupo inmediatamente;
no espera a completar un lote. Dos instancias del modelo con el mismo ID comparten
cuota. El contexto asíncrono del curso se conserva al despachar desde un timer.
`run` entrega al callback la marca exacta de inicio que consumió el cupo; la
instrumentación no debe volver a medirla después de los awaits del SDK.

Ante un HTTP 429, pausa los nuevos envíos de ese modelo, sin cancelar los que ya
están en vuelo. Lee `Retry-After` (segundos o fecha HTTP, sin recortarlo a 60 s),
incluidas las cabeceras de `cause` cuando Gateway envuelve el error. Sin cabecera
válida, espera 2/4/8 segundos antes de hasta tres reintentos; son cuatro intentos
totales y todos vuelven al final de la FIFO. El último 429 también aplica la pausa
al resto de cursos (16 s de backoff si no hay cabecera). La ventana móvil sigue
aplicando aunque termine el backoff. Otros errores marcados como transitorios
conservan un reintento, con 2 s de espera fuera de la FIFO para permitir otros
envíos listos. Los errores permanentes se propagan.

En AI SDK **7.1.4**, `generateText` reintenta por fuera de `doGenerate` y su
`getRetryDelayInMs` descarta ciertas esperas de 60 s o más. Por eso configuramos
`maxRetries: 0`: el limitador controla los reintentos y devuelve el último error
original al workflow. Este admite dos entregas para plan/refuerzo y cinco para unidades sin avanzar; guardar un paso restablece las entregas de la unidad. Referencias verificadas: `node_modules/ai/src/util/prepare-retries.ts`,
`retry-with-exponential-backoff.ts` y `middleware/wrap-language-model.ts`.

Los 120 s de timeout empiezan en cada envío real, después de la espera en cola.
Un `abortSignal` externo también puede cancelar una llamada que espera cupo sin
consumirlo. Los modelos inyectados mediante `AgentOptions.model` son para pruebas;
si se inyecta un modelo real en una comprobación, envolverlo con `rateLimitedModel`.

El pipeline usa `investigarTemario → plan → [investigar si hace falta] → redactar → revisar`,
una lección a la vez dentro del curso y guardado progresivo. Los trabajos de otros
cursos o refuerzos pueden coincidir: la cola actual permite tres trabajos activos
y el limitador no serializa sus respuestas.

**Alcance en AWS:** `AGENTS.md` registra EC2 con `src/local.ts` (API y worker juntos).
`backend/infra/systemd/aprendiendo-backend.service` define un único proceso Node,
sin cluster ni múltiples workers de generación. Esta revisión comprueba la
configuración del repo. La consulta de solo lectura por SSH no pudo verificar el
host porque no hay una clave de host conocida; queda pendiente confirmar el
proceso desplegado. No se cambió AWS. La cuota y los pendientes del limitador viven
en RAM: no se comparten entre réplicas, procesos,
reinicios ni otros consumidores de la misma cuenta de Gateway. Para varias
réplicas haría falta coordinación externa. Los reintentos internos del proveedor
dentro del servicio Gateway no son envíos que este proceso pueda contar.

Pruebas sin red y con relojes simulados:

```bash
nix develop -f shell.nix -c npm test -w backend
nix develop -f shell.nix -c npm run typecheck -w backend
```

La prueba en vivo usa dos cursos simultáneos sobre los símbolos H y O de la tabla
periódica, con los agentes, cola y workflow reales y una instancia compartida
instrumentada de `ModelRequestLimiter`. Usa repositorios de prueba en memoria;
no escribe en Supabase ni llama al backend desplegado. Necesita `AI_GATEWAY_API_KEY`
en `backend/.env` y consume Gateway:

```bash
nix develop -f shell.nix -c npm run agents:concurrent -w backend
```

Genera todos los índices y lecciones de los dos temas, registra cada intento y
guarda checkpoints y el resultado en `/tmp/deskathon-agents/concurrent-courses.json`
(0600, contiene respuestas del quiz). Comprueba el máximo de cinco intentos por
ventana, que ambos cursos lleguen a un estado final y que no quede ninguna lección sin
cerrar; `partial` sigue siendo un resultado editorial posible.
El límite total de esta comprobación es 20 minutos. No requiere migración ni
cambios de variables, rutas, modelos, contratos o configuración de AWS.
Se pueden pasar, en orden, otra ruta de artefacto y otros dos temas después de
`npm run agents:concurrent -w backend --`.

## Investigación del temario y planificación

```ts
import { investigarTemario, planearCurso } from "./agents/index";

const input = { topic: "Probabilidad y estadística", level: "intermediate" as const };
const research = await investigarTemario(input);
const plan = await planearCurso({ ...input, sources: research.sources });
```

`investigarTemario` reutiliza el adaptador nativo de Parallel Search para buscar
conceptos, temarios y prerrequisitos según tema y nivel. `planearCurso` recibe los
fragmentos antes de decidir el índice; no recibe `lessonCount`. Devuelve `Plan`
con entre 1 y 20 unidades ordenadas por prerrequisitos. La cantidad es la longitud
del índice. Comprueba límites de títulos y objetivos y evita repeticiones exactas.
El nivel predeterminado es `beginner`. Los niveles intermedio y avanzado ya existían;
ahora el alumno puede elegirlos desde la portada.

El workflow investiga antes del plan solo si el curso no tiene unidades guardadas.
Conserva el índice existente al reintentar y sigue generando las unidades en secuencia.
El nivel acompaña a la investigación, redacción y revisión de cada lección.
`AGENTS=mock` conserva las firmas y produce datos explícitamente simulados.

Prueba real de los dos alcances solicitados, sin Supabase ni AWS:

```bash
nix develop -f shell.nix -c npm run agents:plans -w backend
```

Prueba «Operador de dirección en C» como Principiante y «Probabilidad y estadística»
como Intermedio. Guarda fuentes, fragmentos, búsquedas, índices y tiempos en
`/tmp/deskathon-agents/adaptive-plans.json` (0600). Exige cantidades de 1–20 y un
índice más amplio para la materia. Usa `AI_GATEWAY_API_KEY` de `backend/.env`;
una llamada fallida termina con código 1 sin sustituirla por un mock.

## Persistencia del índice

Aplicar **`supabase/migrations/0003_adaptive_course_outline.sql` antes del deploy**.
`lessonCount` es `null` mientras no hay índice y después coincide con `units.length`.
La RPC `save_course_plan` guarda título, resumen, total y unidades en una transacción,
con bloqueo por curso. El primer índice guardado gana: ni un reintento ni dos
escritores concurrentes pueden mezclar índices. Los cursos anteriores conservan
sus unidades, IDs, intentos y refuerzos. La cola local deduplica trabajos pendientes
y en curso para que reanudar un plan no lance dos generaciones de la misma unidad.

Prueba con PostgreSQL local desechable (no usa la base remota ni credenciales):

```bash
nix develop -f shell.nix --arg withDatabaseTests true -c bash supabase/test/adaptive-course-outline.sh
```

Comprueba 1/6 unidades, rollback a mitad de la escritura, dos escritores concurrentes,
permisos solo para el servidor y conservación de los datos anteriores.

## Investigación

```ts
import { investigarLeccion } from "./agents/index";

const input = {
  topic: "Punteros en C",
  title: "Direcciones y desreferencia",
  objective: "Usar & para obtener una dirección y * para leer o modificar un entero válido.",
};
const research = await investigarLeccion(input);
```

Configurar `AI_GATEWAY_API_KEY` en el entorno del backend. Todas las llamadas usan
`openai/gpt-5-mini` a través de AI Gateway. La búsqueda fuerza la herramienta
`gateway.tools.parallelSearch()`. Se leen sus resultados nativos, nunca las URLs
o citas de una respuesta escrita por el modelo. Una búsqueda vacía, sin fragmentos
válidos o con error falla explícitamente.

`research.sources` contiene `id`, `ref`, `title`, `url`, `excerpts`, `query` y
`retrievedAt`. Backend debe guardar esos IDs en `sources` bajo la unidad que está
generando; `query` conserva la entrada exacta de la búsqueda como JSON y
`research.searchIds` permite identificar las búsquedas. Las refs (`S1`, etc.) son
locales a la unidad. Conservar fuentes y refs al reintentar la redacción. Si falta
evidencia, incorporar los resultados nuevos sin eliminar las fuentes anteriores:
deduplicar URLs, combinar fragmentos y asignar refs nuevas a las URLs nuevas.

Las pruebas usan el proveedor simulado oficial de AI SDK para comprobar extracción,
validación y errores sin acceso a red. Esos datos simulados no son fuentes reales.

## Redacción

```ts
import { redactarLeccion } from "./agents/index";
const lesson = await redactarLeccion({ ...input, sources: research.sources });
```

Devuelve `Lesson` con `lessonSchema` mediante `generateText` y `Output.object`.
El esquema de salida restringe cada cita a una ref recuperada y a un pasaje
literal de esa misma fuente. Los pasajes son párrafos u oraciones continuas de
los fragmentos originales; el modelo selecciona `excerptId` de un esquema interno
y la app completa `excerpt` copiando el texto original. La forma del contrato
`Lesson` no cambia. Los prompts solo reciben ref, título, URL y pasajes;
los UUID y metadatos de persistencia quedan fuera del modelo.
Incluye ejemplo, ejercicio y quiz con respuestas; **nunca enviar este objeto
directamente al navegador**. Backend separa las respuestas en `question_answers`
y construye la respuesta pública con `getUnitResponseSchema`.

Se comprueban refs, marcadores y procedencia literal de los fragmentos. Una cita
inválida lanza `LessonEvidenceError` con `corrections` y el borrador en `lesson`
para permitir una corrección explícita en el coordinador. Esto verifica procedencia,
no la relación semántica entre afirmación y evidencia: esa tarea es del Revisor.
Para corregir un borrador, pasar `previousLesson` y `review` junto a las fuentes.

## Revisión e integración

```ts
import { revisarLeccion } from "./agents/index";
const review = await revisarLeccion({ ...input, lesson, sources: research.sources });
```

Devuelve el `Review` compartido: `approved`, `needsMoreEvidence`,
`missingEvidence` y `corrections` por ubicación. Compara también las afirmaciones
del texto que no figuran en `citations`, el ejemplo, el ejercicio y el quiz.
Las comprobaciones locales impiden aprobar citas inválidas aunque el modelo las
apruebe. Una revisión contradictoria se convierte en rechazo.

Backend debe guardar `review` en `units.review_notes`. Solo publicar el contenido
cuando `approved=true`. Si `needsMoreEvidence=true`, volver a
`investigarLeccion({ ...input, missingEvidence: review.missingEvidence })`,
combinar los resultados conservando las refs previas y redactar con toda la
evidencia. El ejemplo incluye `mergeResearch` como referencia. Si basta corregir el contenido, volver a
`redactarLeccion({ ...input, sources, previousLesson: lesson, review })`.
Cada corrección trae en `excerpt` el fragmento literal que falla, o `null`.

Si las correcciones no bastan, `redactarLeccion` y `revisarLeccion` aceptan
`compact: true` (solo el objetivo y lo indispensable) o
`mergeWith: { title, objective }` (una sola lección que enseña también la
siguiente del índice). Hay que pasar lo mismo a los dos. `investigarLeccion`
lanza `NoEvidenceError` si la búsqueda funcionó pero no dio fuentes: no conviene
reintentarla igual. El orden de estos pasos está en `workflows/lesson-state.ts`.
Los agentes no escriben en Supabase ni encolan trabajos; Backend conserva sus
IDs de unidad y registra los eventos de cada llamada real.

## Refuerzo: firma para Evaluación

```ts
import {
  generarRefuerzo, redactarRefuerzo, revisarRefuerzo,
  type ReinforcementInput, type ReinforcementResult,
} from "./agents/index";

// generarRefuerzo(input: ReinforcementInput, options?: AgentOptions)
//   => Promise<ReinforcementResult>
const input: ReinforcementInput = {
  failedObjective: "Distinguir la dirección de un entero de su valor apuntado.",
  selectedOption: "*x obtiene la dirección del entero x; &x lee su valor.",
  approvedLesson: {
    lessonMarkdown: approvedLesson.lessonMarkdown,
    exampleMarkdown: approvedLesson.exampleMarkdown,
    exercise: approvedLesson.exercise,
  },
  sources, // Source[] de la misma lección, con ref y fragmentos; no exige query/retrievedAt.
};
const { reinforcement, review } = await generarRefuerzo(input);
// Equivalente en la integración: createRealAgents().reforzar(input).
// reinforcement: { title, contentMarkdown, exercise: { prompt, hints, solution } }
// review: { approved, needsMoreEvidence, missingEvidence, corrections }
```

La entrada usa `Pick<Lesson, "lessonMarkdown" | "exampleMarkdown" | "exercise">`
y `Source[]` compartidos. Pasar el **texto** de la opción elegida, no su UUID.
Evaluación debe cargar del servidor la lección previamente aprobada y sus fuentes,
comprobar que pertenecen al alumno y a la misma unidad y resolver la opción por ID.
No tomar ese contenido del navegador. Los agentes no verifican propiedad ni consultan
Supabase y no necesitan las claves de respuestas ni los distractores del quiz.

Hay un ejemplo completo de entrada y salida, con evidencia **sintética**, en
[`examples/reinforcement-fixture.ts`](examples/reinforcement-fixture.ts):
`reinforcementInputExample` y `reinforcementOutputExample`. Sirve para conectar
el consumidor sin credenciales; no representa una búsqueda ni una aprobación reales.

`redactarRefuerzo` usa `reinforcementSchema`; `revisarRefuerzo` usa `reviewSchema`.
El Revisor comprueba el objetivo, la confusión, la solución y todas las afirmaciones
contra la lección y los fragmentos. Los marcadores ajenos y las aprobaciones
contradictorias se rechazan también en código, usando la misma normalización que
las lecciones. En `corrections`, `target=lesson` se refiere a título o
`contentMarkdown`, `exercise` al enunciado/pistas/solución y `citations` a las fuentes.

`generarRefuerzo` hace **una redacción y una revisión**, sin reintentos de contenido
ocultos. Devuelve también la práctica rechazada y las correcciones para gestionarlas:

- `review.approved=true`: el consumidor puede guardar el refuerzo como `ready`.
- Si se rechaza: conservar `review` y la práctica; no tratarla como aprobada.
  Si necesita evidencia, `missingEvidence` indica qué buscar. Si basta corregir,
  llamar a `redactarRefuerzo({ ...input, previousReinforcement: reinforcement, review })`
  y volver a `revisarRefuerzo({ ...input, reinforcement: corrected })`.
- El coordinador de Evaluación aplica el límite de una ronda y decide el guardado
  de `needs_review`. Los fallos técnicos lanzan un error para que el workflow los maneje.

La ruta del quiz califica, guarda los intentos y encola el refuerzo
(`backend/src/evaluation/`); `workflows/generate-reinforcement.ts` llama a estas
funciones y aplica la ronda de corrección con `corregirRefuerzo`. La fábrica
`createMockAgents().reforzar` devuelve una práctica marcada como simulada, sin red.
Todas las funciones aceptan `AgentOptions` para pruebas y `abortSignal`; cada llamada
tiene el límite común de 120 s y un reintento de transporte. El worker debe pasar su
límite total a `reforzar(input, { abortSignal })`.

Prueba real reproducible, sin Supabase ni AWS, con `AI_GATEWAY_API_KEY` en `backend/.env`:

```bash
# Solo si no existe aún una lección aprobada con fuentes reales:
nix develop -f shell.nix -c npm run agents:demo -w backend
nix develop -f shell.nix -c npm run agents:reinforcement -w backend
```

La prueba exige `status=ready` y `review.approved=true` en la lección guardada.
Genera el refuerzo sobre `&` y `*`, exige su aprobación y luego agrega la afirmación
sin respaldo sobre punteros de 128 bytes con una ref real. Exige que el Revisor
rechace e identifique esa afirmación; un rechazo por otro motivo no pasa la prueba.
Guarda entrada, salida, revisiones, modelo, IDs de búsqueda y tiempos en
`/tmp/deskathon-agents/reinforcement.json` (0600). Acepta rutas alternativas:
`npm run agents:reinforcement -w backend -- /tmp/leccion.json /tmp/refuerzo.json`.
No publica el artefacto ni lo añade a Git. Si falla la revisión negativa, conserva
el resultado positivo ya terminado y sale con código 1; no cambia a mock.

## Prueba en vivo y afirmación sin respaldo

Crear `backend/.env` con `AI_GATEWAY_API_KEY` (archivo ignorado por Git). No se
necesita Supabase ni AWS para probar este módulo. Desde la raíz:

```bash
nix develop -f shell.nix -c npm run agents:demo -w backend
nix develop -f shell.nix -c npm run agents:check-review -w backend
```

La primera orden busca fuentes reales de «Punteros en C», redacta y revisa la
lección. Imprime títulos, URLs, IDs de búsqueda y revisión; guarda los fragmentos,
el contenido y el quiz en `/tmp/deskathon-agents/pointers.json` con permisos 0600.
Incluye respuestas correctas: es un artefacto privado del servidor. Puede pasarse
otra ruta con `-- /tmp/otra-leccion.json` a ambas órdenes.

La segunda orden reutiliza la evidencia guardada y agrega intencionalmente:
«La norma C garantiza que todo puntero ocupa exactamente 128 bytes en cualquier
implementación». La vincula a una fuente recuperada y a un fragmento literal de
esa fuente, por lo que pasa la comprobación de procedencia. Ejecuta **el Revisor
real** y exige que rechace e identifique explícitamente la afirmación sobre
128 bytes. Una aprobación o un rechazo por otro motivo termina con código 1.
Guarda el resultado, el modelo y los IDs de búsqueda en
`/tmp/deskathon-agents/pointers-unsupported-review.json` (0600).

La demo guarda las fuentes, el borrador y la revisión al completar cada paso.
Aplica como máximo una ronda de corrección explícita y registra `revisionRound`:
si fallan las citas literales, vuelve al Diseñador con el borrador y los errores;
si el Revisor pide evidencia, vuelve a investigar antes de redactar. La validación
de citas del sistema no se presenta como una revisión hecha por el modelo.
Devuelve 1 si termina en `needs_review` y conserva los resultados para inspección.
Backend debe coordinar la misma política al integrarlo con la base de datos y
la cola. Una llamada fallida devuelve 1 sin sustituirla por datos simulados.

`npm test` comprueba el adaptador y las validaciones con respuestas simuladas.
**No demuestra la capacidad semántica de GPT**: esa se comprueba con
`agents:check-review` y requiere credenciales y red.

## Validación real registrada

Ambos comandos se ejecutaron con `openai/gpt-5-mini` y terminaron con código 0.
La demo generó una lección `ready` tras una ronda de corrección: cinco fuentes
de GNU, siete citas y dos preguntas. La búsqueda fue
`search_2efecd7be607422224efe7747f9b7d77`.

El caso negativo fue rechazado por el Revisor, que identificó explícitamente la
afirmación falsa sobre 128 bytes. El resultado está en el informe local descrito arriba.
El ejemplo C se compiló con GCC 16.2.0 y
`-std=c17 -Wall -Wextra -Werror -pedantic`; produjo `antes: a = 5` y
`después: a = 10`. El informe está en
`/tmp/deskathon-agents/pointers-example-check.json`.

También pasaron TypeScript en los tres workspaces y las 26 pruebas (20 de
agentes y 6 de contratos). Los resultados de una generación nueva pueden variar;
se mantiene el límite de una ronda y el estado `needs_review` si no se aprueba.

APIs verificadas contra AI SDK 7.1.4 y su código instalado:
[Parallel Search](https://vercel.com/ai-gateway/models/parallel/search),
[salidas estructuradas](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data).

### Plan y refuerzo: validación real

Las pruebas nuevas se ejecutaron con la credencial del backend y
`openai/gpt-5-mini`, sin sustituir las llamadas por respuestas simuladas:

| Flujo | Tiempo | Resultado observado |
| --- | --- | --- |
| Plan: Punteros en C | 6814 ms | Tres unidades: declaración/tipos, & y *, acceso a arrays. |
| Plan: Probabilidad condicional | 5653 ms | Tres unidades: definición, probabilidad total/Bayes, independencia/procesos secuenciales. |
| Generar y revisar refuerzo | 18401 ms | Aprobado; explicación y práctica sobre dirección frente a valor. |
| Revisar refuerzo con afirmación sin respaldo | 8735 ms | Rechazo que identifica explícitamente la afirmación de 128 bytes. |

Se inspeccionaron los objetivos de ambos planes para comprobar su relación con
el tema y su progresión. El refuerzo reutilizó la lección y las cinco fuentes
reales de GNU descritas arriba; no hizo una búsqueda nueva. La solución C se
compiló con GCC 16.2.0 y `-std=c17 -Wall -Wextra -Werror -pedantic` y ejecutó
la modificación del entero de 7 a 21. Informe privado:
`/tmp/deskathon-agents/reinforcement-example-check.json`.

Pasaron `npm run typecheck` en los tres workspaces y `npm test`: 53 pruebas
(33 de agentes, 14 de backend/integración y 6 de contratos). Las pruebas sin red
validan contratos, entradas, correcciones, procedencia y conexión con el workflow;
la detección semántica se verificó con el comando real del refuerzo.
Los tiempos y aprobaciones de una llamada nueva pueden variar.


## Evidencia de entrada y límite editorial

El planificador usa un esquema interno que extiende `planSchema` con
`firstLessonEvidence` (objeto o `null`). Recibe cada fragmento con su `excerptIndex`
desde 0 y selecciona solo los que explican todo el primer objetivo. `firstLessonResearch`
comprueba objetivo exacto, cobertura declarada, refs e índices recuperados antes de reutilizar.
El Revisor siempre comprueba el contenido final. Los contratos HTTP siguen usando `Plan`.

`course_research` guarda la investigación inicial. `save_course_plan_with_evidence`
(migración 0005, posterior a 0004) crea el índice y el checkpoint de la primera unidad
juntos. Un error en planificación conserva la búsqueda y un reinicio tras esa transacción
retoma la redacción sin buscar otra vez. Sin selección suficiente se hace la búsqueda específica.

El workflow tiene dos revisiones editoriales de la unidad: borrador inicial y una única
corrección compacta. Si falta evidencia de un concepto esencial, busca ese concepto
y después compacta con todos los fragmentos disponibles. Una búsqueda vacía o repetida
conserva las fuentes y las observaciones anteriores; no obliga a mantener detalles accesorios. Tras otro rechazo descarta el borrador y prueba una sola fusión breve
con la siguiente unidad en cola, redactada de nuevo y revisada con ambos objetivos.
Una fusión rechazada falla solo la unidad actual y encola la siguiente, que conserva su lugar y se intenta por separado. Los errores técnicos
repiten el paso persistido sin gastar un rechazo ni crear otro trabajo de fusión.

`backend/test/first-lesson-latency.test.ts` mide **solo una simulación**: cuatro llamadas
con selección suficiente, cinco con búsqueda específica. Registra por separado espera
FIFO y respuesta del modelo simulado; los milisegundos de ese test no son datos del proveedor.


## Rescate de habilidades esenciales

`prompts/objective.ts` define el criterio común del planificador, Diseñador y Revisor.
Un objetivo describe una habilidad que se pueda demostrar. La cantidad de repeticiones,
los escenarios y el formato de entrega pertenecen a la actividad salvo que sean esenciales.
En un índice antiguo se conserva el objetivo original: la lección puede simplificar lo
accesorio, pero debe enseñar cada parte esencial con evidencia. El Revisor debe rechazar
la omisión de una parte indispensable, también en una versión compacta o fusionada.

La corrección siempre entra en `compact`, incluso cuando primero busca evidencia.
`parseState` adapta checkpoints anteriores en `write` con una corrección ya iniciada,
sin repetir el paso guardado ni restablecer el contador. Los errores técnicos siguen
el mismo mecanismo de reintento y no consumen el presupuesto editorial.

`rejectionReason` usa la revisión persistida para distinguir falta de evidencia
indispensable, citas inválidas y otros rechazos editoriales. El fallo conserva el detalle
y el objetivo sin cubrir en la unidad y en los eventos; al finalizar se agrega al error interno del curso.

La regresión de seis lecciones está en `backend/test/essential-lesson-rescue.test.ts`.
Usa respuestas de modelo simuladas y los adaptadores reales de redacción y revisión,
con sus esquemas y comprobaciones de citas. Verifica rescate con búsqueda vacía/repetida,
fallo por un concepto esencial ausente aunque lleguen tres fuentes nuevas, continuación en orden,
recuperación de checkpoints/reinicio/429 y diagnóstico del cierre. No sustituye una
validación semántica del modelo real sobre un curso nuevo.


## Continuación tras una unidad fallida

Aplicar `0006_continue_after_lesson_failure.sql` después de 0005 antes de desplegar este backend. `fail_lesson` registra solo el fallo actual; `publish_lesson` permite avanzar tras `ready` o `failed` y bloquea anteriores pendientes. Se mantienen la publicación y la fusión atómicas y los permisos solo servidor.

`advanceCourse` selecciona la primera unidad no terminal al terminar cada trabajo y al recuperar un curso abierto. El paso persistido `next=close` se conserva por compatibilidad, pero ahora falla solo esa unidad. Un reinicio tras guardar el fallo no lo repite ni pierde el encolado de la siguiente. No se reabren cursos históricos cerrados.

`LessonInput.uncoveredObjectives` incluye los objetivos anteriores fallidos. Investigador, Diseñador y Revisor intentan respaldar el concepto previo pertinente en la nueva lección. No se inventan mecanismos ni se omiten partes esenciales para aprobarla; si tampoco se rescata, se registra ese fallo y se avanza.

`backend/test/continue-generation.test.ts` usa agentes simulados y cola/repositorios de prueba: verifica seis lecciones con fallo de la segunda tras compactar y fusionar (cinco publicadas), seis con fusión aprobada (cinco publicadas, seis objetivos cubiertos), reinicio tras fallo, orden y dependencias sin evidencia. `supabase/test/continue-generation.sh` verifica las restricciones y transacciones en PostgreSQL real desechable. `initialLessonCount` del contrato HTTP conserva la estimación original para el frontend; los diagnósticos siguen dentro del backend.
