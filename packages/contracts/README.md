# @deskathon/contracts

Tipos, validación Zod y datos de prueba que comparten el frontend y el backend.

Desde la raíz del repo: `npm install`, `npm run typecheck` y `npm test`.

## Uso

```ts
import { getUnitResponseSchema, type GetUnitResponse } from "@deskathon/contracts";
import { unitReadyFixture } from "@deskathon/contracts/fixtures";
```

El paquete se publica como TypeScript sin compilar, así que cada aplicación necesita:

- `"@deskathon/contracts": "*"` en las `dependencies` de su `package.json`.
- En `frontend/next.config.ts`: `transpilePackages: ["@deskathon/contracts"]`.

## Qué fixture usar

| Fixture | Representa |
| --- | --- |
| `courseQueuedFixture` | Curso sin índice: `lessonCount=null` y `units=[]` |
| `courseGeneratingFixture` | Curso con una lección lista, una generándose y otra en cola, más la actividad de los agentes |
| `courseReadyFixture` | Curso terminado |
| `unitReadyFixture` | Lección con fuentes y quiz sin contestar |
| `attemptRequestFixture` | Respuestas que envía el alumno; falla la segunda |
| `answerKeyFixture` | Respuestas correctas, solo para la calificación en el servidor |
| `attemptFailedFixture` | Resultado esperado de ese intento, con el refuerzo en cola |
| `reinforcementReadyFixture` | Ese mismo refuerzo ya generado |
| `unitReinforcedFixture` | Lección al recargar, con el intento y el refuerzo guardados |
| `planFixture` | Salida del Diseñador al planear |

## Reglas del contrato

- `POST /api/courses` acepta `{ topic, level? }`: `level` es `beginner` (por defecto), `intermediate` o `advanced`. Un valor inválido se rechaza.
- `GET /api/courses/:id` devuelve `lessonCount=null` antes del índice; después es la cantidad actual de `units` (1–20), que puede reducirse por una fusión. `initialLessonCount` es `null` antes del plan y después conserva su tamaño original (máximo estimado), obtenido de los objetivos persistidos. Ambos campos viajan en la respuesta.

El archivo de intercambio `DeskaCourse` (formato `aprendiendo-machin`, versión 1) se define en [src/deska.ts](src/deska.ts). Se genera en el navegador a partir de las unidades `ready` y se valida al exportar e importar con [course.js](../../deska-panel/course.js). `position` conserva la posición interna original y `ref` vincula cada cita con una fuente de la misma lección. No contiene datos de sesión, quiz, intentos ni refuerzos. Si cambia el formato, actualiza el tipo, la exportación, el validador y el ejemplo del panel junto con [sus pruebas](../../frontend/test/deska.test.ts).

- Los campos de contenido son `null` y las listas están vacías hasta que se generan. Mirar siempre `status`.
- `[S1]` en `lessonMarkdown` corresponde a la fuente cuyo `ref` es `S1`.
- Se puede contestar todo el quiz o solo algunas preguntas; `score.total` cuenta las contestadas.
- Cada objetivo fallado tiene su práctica. Después del intento, consultar `GET /api/units/:unitId` hasta que deje de estar en `queued` o `generating`.
- `latestResult` junta la última respuesta a cada pregunta, aunque vengan de intentos distintos.
- Las respuestas que no son 2xx siguen `apiErrorSchema`.

El curso conserva los estados internos `ready`, `partial` y `failed` y sus motivos para diagnóstico. La interfaz del alumno presenta todas las terminaciones con las lecciones disponibles, sin esas etiquetas ni objetivos faltantes. Solo las unidades `ready` tienen fichas y enlaces; `position` ordena y permite navegar entre aprobadas aunque haya huecos. Los mensajes de `events` pueden contener diagnósticos privados de generación: la interfaz muestra actividad general según `step`, sin renderizar esos mensajes.
