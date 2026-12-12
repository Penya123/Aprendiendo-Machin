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
- `GET /api/courses/:id` devuelve `lessonCount=null` antes del índice; después es la cantidad real de `units` (1–20).
- Los campos de contenido son `null` y las listas están vacías hasta que se generan. Mirar siempre `status`.
- `[S1]` en `lessonMarkdown` corresponde a la fuente cuyo `ref` es `S1`.
- Se puede contestar todo el quiz o solo algunas preguntas; `score.total` cuenta las contestadas.
- Cada objetivo fallado tiene su práctica. Después del intento, consultar `GET /api/units/:unitId` hasta que deje de estar en `queued` o `generating`.
- `latestResult` junta la última respuesta a cada pregunta, aunque vengan de intentos distintos.
- Las respuestas que no son 2xx siguen `apiErrorSchema`.
