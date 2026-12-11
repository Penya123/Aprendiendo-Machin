# Agentes e investigación

Módulo exclusivo del servidor. Reutiliza `Lesson`, `Review`, `Source` y los esquemas
de `@deskathon/contracts`; no modifica los contratos de la API.

Desde la raíz, todas las instalaciones y comprobaciones se ejecutan con Nix:

```bash
nix develop -f shell.nix
npm ci
npm run typecheck
npm test
```

El entorno proporciona Node.js 24 y npm. `backend/package.json` es el arranque
mínimo del workspace para este módulo; todavía no configura la API ni el worker.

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
`openai/gpt-5.4-mini` a través de AI Gateway. La búsqueda fuerza la herramienta
`gateway.tools.parallelSearch()`. Se leen sus resultados nativos, nunca las URLs
o citas de una respuesta escrita por el modelo. Una búsqueda vacía, sin fragmentos
válidos o con error falla explícitamente.

`research.sources` contiene `id`, `ref`, `title`, `url`, `excerpts`, `query` y
`retrievedAt`. Backend debe guardar esos IDs en `sources` bajo la unidad que está
generando; `query` conserva la entrada exacta de la búsqueda como JSON y
`research.searchIds` permite identificar las búsquedas. Las refs (`S1`, etc.) son
locales a esa investigación. Conservar fuentes y refs al reintentar la redacción;
si se vuelve a investigar, usar el nuevo conjunto completo al redactar y revisar.

Las pruebas usan el proveedor simulado oficial de AI SDK para comprobar extracción,
validación y errores sin acceso a red. Esos datos simulados no son fuentes reales.

APIs verificadas contra AI SDK 7.1.4 y su código instalado:
[Parallel Search](https://vercel.com/ai-gateway/models/parallel/search),
[salidas estructuradas](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data).
