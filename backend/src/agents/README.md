# Agentes e investigación

Módulo exclusivo del servidor. Reutiliza `Lesson`, `Review`, `Source` y los esquemas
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

## Planificador

```ts
import { planearCurso } from "./agents/index";

const plan = await planearCurso({
  topic: "Punteros en C",
  level: "beginner", // beginner | intermediate | advanced
  lessonCount: 3,    // entero de 1 a 20
});
```

Devuelve el `Plan` compartido con unidades ordenadas por prerrequisitos. Usa
`planSchema`, el modelo y el límite de tiempo comunes. Valida el número exacto,
los límites de títulos y objetivos y que no se repitan. Si la cantidad difiere,
lanza `CoursePlanError` con `expected` y `actual`: no completa ni trunca el plan.
El workflow conserva su política de reintento y estado `failed` al agotarlos.

`AGENTS=real` conecta `createRealAgents().planear` con esta función. `AGENTS=mock`
conserva el planificador simulado y no necesita credenciales. Para probar los dos
temas de la demo con el modelo real, sin Supabase ni AWS:

```bash
nix develop -f shell.nix -c npm run agents:plans -w backend
```

Imprime los objetivos para revisar su pertinencia y guarda planes, modelo y tiempos
por tema en `/tmp/deskathon-agents/plans.json` (0600). Usa la clave del servidor
en `backend/.env`; una llamada fallida sale con código 1 sin sustituirla por un mock.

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
Después de una ronda automática, dejar `needs_review` si sigue sin aprobación.
Los agentes no escriben en Supabase ni encolan trabajos; Backend conserva sus
IDs de unidad y registra los eventos de cada llamada real.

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
