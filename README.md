<div align="center">

<img src="docs/screenshots/banner.jpg" alt="Aprendiendo Machín · Cursos con IA, fuentes reales y prácticas de refuerzo · Deskathon 2026. Ilustración de un equipo trabajando junto a una pizarra con el flujo Investigador → Diseñador → Revisor y Error → Práctica." width="100%">

# Aprendiendo Machin

**Escribe qué quieres aprender. Tres agentes de IA preparan tu curso con fuentes reales, y cada error del quiz se convierte en una práctica nueva.**

[Probar la web](https://aprendiendo-machin.vercel.app) · [Cómo funciona](#cómo-funciona) · [Ejecutar en local](#ejecutar-en-local) · [Panel de Deska](#llévalo-a-deska)

<br/>

<img src="docs/screenshots/portada.png" alt="Portada de Aprendiendo Machin: la ficha «¿Qué quieres aprender hoy?» con el campo del tema, el selector de nivel y el botón «Generar curso»" width="900">

</div>

---

Aprender solo por internet obliga a elegir entre dos males: buscar y ordenar el material uno mismo, o confiar en un chatbot que redacta con seguridad y sin decir de dónde sale lo que afirma. **Aprendiendo Machin** une las dos cosas buenas: la persona escribe un tema, como «Punteros en C» o «Probabilidad condicional», y recibe un curso estructurado en el que **cada afirmación importante apunta al fragmento literal de la fuente que la respalda**.

El curso no termina al generarse. Cuando el alumno falla una pregunta del quiz, la app detecta qué objetivo no domina y los agentes **añaden al curso una práctica de refuerzo** escrita para ese error concreto.

## El recorrido

1. **Un solo campo.** Escribes el tema, eliges el nivel (Principiante por defecto, Intermedio o Avanzado) y pulsas **Generar curso**. No hay registro: la app crea una sesión anónima.
2. **Estudias mientras se genera.** El índice aparece en cuanto existe el plan, y cada lección se publica en cuanto el Revisor la aprueba. En nuestras pruebas, la primera está lista en unos 2 minutos y el curso completo en 4 a 9.
3. **Cada lección trae** la explicación, un ejemplo, un ejercicio con pistas y solución, las fuentes consultadas y un quiz. Las marcas `[S1]`, `[S2]`… del texto llevan a la fuente y al fragmento exacto que la respalda.
4. **El quiz califica en el servidor.** Si fallas, se genera una práctica de refuerzo centrada en el objetivo que fallaste, revisada contra la misma lección.
5. **Todo se conserva.** Al recargar, siguen ahí el curso, tus respuestas y tus prácticas. Los cursos recientes se recuerdan en el navegador.
6. **Llévatelo.** Exporta las lecciones a un panel de [Deska](https://www.deska.dev) para estudiarlas sin conexión o consultarlas desde un agente.

## Qué lo hace distinto

| | |
| --- | --- |
| **Evidencia verificable, no solo enlaces** | El Investigador busca fuentes reales con Parallel Search. El Diseñador solo puede citar fragmentos que el Investigador recuperó: elige la fuente y el fragmento, y la app copia el texto original. El modelo nunca transcribe una cita, así que no puede inventarla. |
| **Un revisor que puede decir que no** | Antes de publicarse, cada lección pasa por un Revisor que compara afirmaciones, ejemplo, ejercicio y quiz con la evidencia. Si no aprueba, la lección se corrige, se reduce a lo que sí está respaldado o se combina con la siguiente. **Solo se publican lecciones aprobadas.** |
| **El error es material de estudio** | Un fallo en el quiz no termina en un «incorrecto»: abre una práctica nueva dentro del mismo curso, específica para esa confusión. |
| **Actividad real, sin teatro** | La barra de progreso muestra lo que el sistema está haciendo de verdad, leído de los eventos que registra el workflow (`workflow_events`). No hay animaciones de relleno ni razonamiento interno del modelo. |

## Cómo funciona

### Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    W["Web · Next.js<br/>(Vercel)"]
  end
  subgraph AWS EC2
    N["nginx + HTTPS"] --> A["API · Hono<br/>(Node.js)"]
    A <--> Q["Cola en memoria<br/>(worker en el mismo proceso)"]
    Q --> G["Workflow de agentes"]
  end
  S[("Supabase<br/>Postgres + Auth")]
  AI["Vercel AI Gateway<br/>GPT-5 mini · Parallel Search"]

  W -- "sesión anónima" --> S
  W -- "Bearer token" --> N
  A -- "clave secreta" --> S
  G --> AI
  G --> S
```

- **`frontend/`**: Next.js (App Router) en Vercel. Solo interfaz: no guarda secretos ni llama a los modelos. Obtiene una sesión anónima de Supabase y llama a la API con su token.
- **`backend/`**: API HTTP con Hono y el worker de generación, en una instancia EC2 detrás de nginx. Valida el token del alumno con Supabase y escribe con la clave secreta, comprobando en código que cada curso pertenece a quien lo pide.
- **`packages/contracts/`**: esquemas Zod, tipos de la API y fixtures que comparten las dos aplicaciones (`@deskathon/contracts`). Es la fuente de verdad del contrato.
- **`supabase/`**: migraciones del esquema, políticas RLS y funciones SQL que publican y cierran cursos de forma atómica.

### Los tres agentes

Los tres usan **GPT-5 mini** (`openai/gpt-5-mini`) a través de Vercel AI Gateway, con salidas estructuradas validadas con Zod. Cambian las instrucciones y lo que recibe cada uno.

| Agente | Recibe | Entrega |
| --- | --- | --- |
| **Investigador** | El tema, o el objetivo de una lección y qué evidencia faltó | Resultados reales de Parallel Search: título, URL y fragmentos. La app asigna los identificadores `S1`, `S2`… |
| **Diseñador** | Tema y fuentes para planear; objetivo y fragmentos para redactar; error del alumno y lección aprobada para reforzar | El índice (de 1 a 20 lecciones), cada lección con ejemplo, ejercicio y quiz, o una práctica de refuerzo |
| **Revisor** | Borrador, afirmaciones, quiz y fragmentos de evidencia | Aprobación, o correcciones puntuales indicando si falta buscar más evidencia |

### Generación de un curso

```mermaid
flowchart TD
  T([Tema y nivel]) --> R0[Investigador: delimita el temario]
  R0 --> P[Diseñador: índice de 1 a 20 lecciones]
  P --> L{{Para cada lección, en orden}}
  L --> R[Investigador: fuentes de la lección]
  R --> D[Diseñador: redacta con citas]
  D --> C{¿Citas válidas?}
  C -- sí --> V{Revisor}
  C -- no --> X
  V -- aprueba --> OK[Publicar la lección]
  V -- rechaza --> X[Corregir: reducir a lo respaldado<br/>o combinar con la siguiente]
  X --> R
  X -- sin más rondas --> F[La lección se descarta<br/>y se pasa a la siguiente]
  OK --> L
  F --> L
```

1. **Temario primero.** Antes de planear, el Investigador recupera fuentes sobre el tema. El Diseñador decide cuántas lecciones necesita el curso según la evidencia y el nivel, en lugar de partir de un número fijo.
2. **Una lección a la vez.** Las lecciones se generan en orden, y cada una se publica en cuanto se aprueba. Así el alumno puede empezar la primera mientras se preparan las demás.
3. **Las citas se comprueban dos veces.** La app verifica que cada cita apunte a una fuente recuperada para esa lección. Además, la base de datos lo exige con una clave foránea compuesta `(unit_id, source_id)`: una cita a una fuente de otra lección no se puede guardar.
4. **Rescate antes de rendirse.** Si el Revisor rechaza el borrador, el Diseñador hace una corrección que se queda solo con lo que respaldan las fuentes; si falta evidencia, el Investigador busca más antes. Si aun así no se aprueba y la siguiente lección no ha empezado, se combinan las dos. Si nada funciona, esa lección no se publica y el curso sigue con la siguiente.
5. **Nada se pierde.** Cada paso se guarda en `unit_drafts` antes de continuar. Un fallo técnico solo repite el paso pendiente, con las mismas fuentes y el mismo borrador. Al reiniciar, el servidor retoma los cursos que dejó a medias.

### Quiz y refuerzo

- Las respuestas correctas viven en `question_answers`, una tabla que **el navegador no puede leer**: tiene RLS activado, no tiene políticas y no da privilegios a los roles del cliente. La API de lecciones nunca las devuelve.
- La calificación se calcula en código, en el servidor. Cada resultado indica el objetivo de aprendizaje evaluado.
- Por cada objetivo fallado, el Diseñador escribe una práctica a partir de la opción que eligió el alumno y de la lección aprobada; el Revisor la comprueba antes de mostrarla. Hay **una práctica por alumno, lección y objetivo**: repetir el mismo error devuelve la que ya existe.

### Datos y seguridad

- **Sin cuentas.** Cada visitante recibe una sesión anónima de Supabase Auth. Con RLS, el navegador solo puede *leer* sus propios datos; todo lo demás lo escribe el servidor.
- **Los secretos solo existen en el backend.** El frontend tiene únicamente la URL de la API y la clave publicable de Supabase.
- **Contenido generado, mostrado con cuidado.** El Markdown de las lecciones se renderiza sin HTML crudo, y una marca `[S9]` que no corresponde a ninguna fuente de la lección se oculta.
- **Cuota compartida.** Un limitador reparte las llamadas a AI Gateway entre todos los cursos que se generan a la vez y espera cuando el proveedor pide reducir el ritmo, en lugar de fallar.

## Llévalo a Deska

El repositorio incluye un **panel para [Deska](https://www.deska.dev)** (`deska-panel/`), un lector local para estudiar el curso sin conexión. Los agentes de Deska también pueden consultarlo mediante tres acciones MCP.

![Índice y primera lección del curso de ejemplo en el panel de Deska](deska-panel/screenshots/1-curso.png)

**Instalarlo.** Necesitas Deska de escritorio 2.9 o posterior (SDK 8). En Deska, ve a **Marketplace → Yours → My panels → Create a panel → Build a panel → Load a folder** y elige la carpeta `deska-panel/` de este repositorio. Cuando aparezca **Ready**, pulsa **Add to canvas**. El panel es HTML, CSS y JavaScript, así que no hay que compilarlo.

**Probarlo sin configurar nada.** Pulsa **Probar con «Punteros en C»** para cargar un curso de ejemplo de tres lecciones.

**Pasar un curso de la web al panel.**
1. En el índice del curso, pulsa **Exportar a Deska**. Se descarga un JSON con las lecciones aprobadas.
2. En el panel, pulsa **Importar curso** y elige ese archivo. Una importación inválida no borra el curso que ya tenías.

El archivo conserva el número de cada lección, el objetivo, el texto, el ejemplo, el ejercicio, las fuentes y las citas. **No incluye** el quiz, las respuestas, los intentos, las prácticas personales ni identificadores internos. Su formato es `DeskaCourse` (`packages/contracts/src/deska.ts`), y la web y el panel lo validan con el mismo módulo (`deska-panel/course.js`).

**Acciones para agentes.** Con **Your agents can use this panel's MCP** activado, una tarea supervisada de Deska puede usar estas acciones:

| Acción | Entrada | Resultado |
| --- | --- | --- |
| `listar_lecciones` | `{}` | Título del curso y lecciones disponibles |
| `leer_leccion` | `{ "numero": 2 }` | Objetivo, contenido, ejemplo, ejercicio, fuentes y citas, sin cambiar la lección abierta |
| `abrir_leccion` | `{ "numero": 2 }` | Abre esa lección en el panel |

Por ejemplo: *«Abre la segunda lección de Aprendiendo Machin y dime qué ejercicio propone y qué fuente respalda la explicación.»* El panel solo pide el permiso `agent` y no se conecta a internet: las URL de las fuentes se muestran como texto.

## Ejecutar en local

Necesitas **Node.js 22 o posterior** y npm. Si usas Nix, `nix develop -f shell.nix` prepara el entorno con Node.js 24.

### Modo demo, sin servicios

```sh
npm ci
npm run dev -w frontend
```

Abre <http://localhost:3000>. Sin `NEXT_PUBLIC_API_URL`, la web usa una API simulada en el navegador que imita el contrato completo: la generación progresiva, el quiz y el refuerzo tras un error. Sirve para ver la interfaz sin claves ni costo.

### Con el backend y los agentes

1. **Supabase.** Crea un proyecto, activa **Anonymous sign-ins** (Authentication → Sign In / Providers) y aplica en orden las migraciones de `supabase/migrations/` (`0001` a `0006`) con `supabase db push` o desde el SQL Editor.
2. **Backend.** Copia `backend/.env.example` a `backend/.env`:

   | Variable | Valor |
   | --- | --- |
   | `SUPABASE_URL` | URL del proyecto, `https://<proyecto>.supabase.co` |
   | `SUPABASE_SECRET_KEY` | Clave secreta del proyecto (`sb_secret_…`) |
   | `CORS_ORIGIN` | Orígenes permitidos, separados por comas, p. ej. `http://localhost:3000` |
   | `AGENTS` | `mock` (agentes simulados, sin costo) o `real` |
   | `AI_GATEWAY_API_KEY` | Clave de Vercel AI Gateway; obligatoria con `AGENTS=real` |
   | `PORT` | Opcional, `8787` por defecto |

3. **Frontend.** Crea `frontend/.env.local`:

   | Variable | Valor |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable (`sb_publishable_…`) |
   | `NEXT_PUBLIC_API_URL` | `http://localhost:8787` |

4. **Arranque**, en dos terminales:

   ```sh
   npm run dev -w backend    # API + worker en http://localhost:8787 (GET /health)
   npm run dev -w frontend   # http://localhost:3000
   ```

Empieza con `AGENTS=mock` para comprobar la conexión sin gastar créditos y cambia a `real` cuando funcione.

### Probar los agentes por separado

Con `AI_GATEWAY_API_KEY` en `backend/.env`, estos comandos ejecutan los agentes reales sin pasar por la API. Escriben sus resultados en `/tmp/deskathon-agents/`.

| Comando | Qué hace |
| --- | --- |
| `npm run agents:plans -w backend` | Planea cursos de ejemplo |
| `npm run agents:demo -w backend` | Investiga, redacta y revisa una lección sobre punteros |
| `npm run agents:check-review -w backend` | Inserta una afirmación falsa con una cita real y exige que el Revisor la rechace |
| `npm run agents:reinforcement -w backend` | Genera y revisa una práctica de refuerzo; requiere `agents:demo` antes |

## Pruebas

```sh
npm run typecheck        # los tres workspaces, incluidos los tipos de rutas de Next
npm test                 # backend, contratos y frontend
npm run lint -w frontend
```

La batería cubre el workflow de generación con agentes simulados, incluidos reintentos, rescates, combinación de lecciones y cierre del curso. También cubre los agentes con respuestas simuladas, la calificación y el refuerzo, los contratos, la exportación a Deska y las acciones MCP. `supabase/test/` contiene pruebas SQL de las funciones de publicación y cierre.

## API

Todas las rutas exigen `Authorization: Bearer <token de Supabase>`.

| Ruta | Descripción |
| --- | --- |
| `POST /api/courses` | `{ topic, level? }` → `202 { courseId }`. Crea el curso y lo pone en cola. |
| `GET /api/courses/:courseId` | Título, estado, índice con el estado de cada lección y la actividad del workflow (`events`). |
| `GET /api/units/:unitId` | Lección, ejemplo, ejercicio, fuentes, citas y quiz sin las respuestas, más el último resultado del alumno y sus prácticas. |
| `POST /api/units/:unitId/quiz-attempts` | `{ answers: [{ questionId, optionId }] }` → puntuación, resultado por pregunta y prácticas de refuerzo. |
| `GET /health` | Comprobación de vida, sin autenticación. |

Los cursos, las lecciones y las prácticas terminan siempre en un estado final (`ready`, `failed` y, en los cursos, `partial`). Mientras están en `queued` o `generating`, la web vuelve a consultarlos cada 2 segundos y aguanta caídas pasajeras del servidor sin perder lo que ya muestra.

## Estructura del repositorio

```text
frontend/                 Web · Next.js, Tailwind y react-markdown
  src/app/                Portada, índice del curso y visor de lecciones
  src/components/         Formulario, progreso, lección, fuentes, quiz, refuerzo, exportación
  src/lib/                Cliente de la API, sesión de Supabase, modo demo
backend/                  API y worker
  src/http/               Hono: rutas, CORS, autenticación
  src/agents/             Investigador, Diseñador y Revisor, prompts, limitador de cuota
  src/workflows/          Plan, lecciones paso a paso, refuerzo, cola
  src/evaluation/         Calificación del quiz y disparo del refuerzo
  src/db/                 Repositorios sobre Supabase
  infra/                  nginx y servicio de systemd para la EC2
packages/contracts/       Esquemas Zod, tipos de la API, formato de Deska y fixtures
supabase/                 Migraciones (esquema, RLS, funciones SQL) y pruebas SQL
deska-panel/              Panel de Deska: lector local y acciones MCP
```

## Despliegue

- **Frontend** en Vercel, con *Root Directory* = `frontend` y las tres variables `NEXT_PUBLIC_*`.
- **Backend** en una instancia EC2: la API corre como servicio de systemd ([`backend/infra/systemd/`](backend/infra/systemd/)) detrás de nginx con HTTPS de certbot ([`backend/infra/nginx/`](backend/infra/nginx/)). Tras actualizar el código o el `.env`, ejecuta `sudo systemctl restart aprendiendo-backend`; los logs se ven con `journalctl -u aprendiendo-backend -f`.

El plan inicial contemplaba Lambda y SQS. Lo cambiamos por una instancia con la cola en memoria: así la generación no tiene el límite de 15 minutos de Lambda y el despliegue es más simple para una demo.

## Limitaciones conocidas

- La cola vive en memoria y el limitador de cuota es por proceso, así que el backend está pensado para **una sola instancia**. Para escalar habría que pasar la cola a SQS y compartir la cuota.
- Un curso tarda varios minutos en completarse y depende de la cuota de AI Gateway. Algunas lecciones no superan la revisión y no se publican: es el precio de no mostrar contenido sin respaldo.
- La sesión es anónima y vive en el navegador: abrir la app en otro dispositivo empieza de cero. Para llevarte un curso, usa la exportación a Deska.
- La interfaz y el contenido generado están en español.

---

<div align="center">

Hecho para el **Deskathon 2026**.

</div>
