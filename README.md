# Aprendiendo Machin

Escribe lo que quieres aprender. En la web, un diseñador organiza el curso, un investigador busca fuentes y un revisor comprueba las lecciones. Puedes estudiar cada ficha cuando esté lista. Si fallas una pregunta del quiz, el curso incorpora una práctica sobre el objetivo que necesitas repasar.

El panel de **Deska** permite llevarte las lecciones aprobadas y estudiarlas sin conexión. Incluye un curso de ejemplo de tres lecciones sobre **Punteros en C**. Puedes probarlo sin configurar la web, Supabase ni AWS.

## Instalar el panel de Deska

Usa Deska de escritorio 2.9.0 o posterior, con SDK 8. Hay dos formas de cargar el lector.

- **Marketplace.** Después de la [aprobación de Deska](https://www.deska.dev/docs/panel-publishing), busca **Aprendiendo Machin** en [Marketplace → Panels](https://www.deska.dev/panels), selecciona **Install** y ábrelo en el lienzo. Si aún no aparece, usa la carpeta del repositorio.
- **Desde el repositorio.** Descarga el repositorio y descomprímelo. En Deska entra en **Marketplace → Yours → My panels → Create a panel → Build a panel → Load a folder**. Selecciona [deska-panel/](deska-panel/), la carpeta que contiene `panel.json`. Cuando aparezca **Ready**, pulsa **Add to canvas**. El panel se carga directamente, sin compilarlo.

Para probarlo al abrirlo por primera vez, pulsa **Probar con «Punteros en C»**. Selecciona **PC.2**, resuelve el ejercicio y pulsa una marca como **[S1]** para consultar la fuente dentro de la ficha. El ejemplo utiliza datos de demostración y paráfrasis de las fuentes.

![Índice y primera lección del curso de ejemplo en Deska](deska-panel/screenshots/1-curso.png)

## Llevar un curso de la web a Deska

1. En la web, abre el índice desde la misma sesión en la que generaste el curso. En cuanto haya una lección lista, pulsa **Exportar a Deska**.
2. En el panel, pulsa **Importar curso** o **Cambiar curso** y selecciona el archivo JSON. Una importación válida reemplaza la copia local anterior. Si el archivo es incompatible, se conserva el curso guardado.
3. Estudia las fichas. El panel recuerda el último curso y la lección seleccionada en este equipo. Si se aprueban más lecciones, repite la exportación y la importación.

El archivo conserva los números originales, los objetivos, el texto, los ejemplos, los ejercicios con pistas y solución, las fuentes y las citas. Excluye credenciales, identificadores internos, quiz, intentos y refuerzos personales. El lector admite un archivo de hasta 2 MiB y 20 lecciones. La carpeta de desarrollo y la instalación del Marketplace tienen almacenamientos independientes.

## Consultar el curso con un agente

Activa **Your agents can use this panel’s MCP** si quieres que las tareas supervisadas locales puedan leer el curso y cambiar la lección seleccionada. El lector funciona también sin este permiso. El panel no se conecta a internet. Las direcciones de las fuentes se muestran como texto que puedes copiar.

| Acción | Entrada | Resultado |
| --- | --- | --- |
| `listar_lecciones` | `{}` | Título del curso y números y títulos disponibles. |
| `leer_leccion` | `{"numero":2}` | Objetivo, contenido, ejemplo, ejercicio, fuentes y citas. Conserva la selección actual. |
| `abrir_leccion` | `{"numero":2}` | Selecciona la ficha en el panel y guarda la selección. Devuelve `{"ok":true}` si tiene éxito. |

Mantén el panel visible y abre una tarea supervisada local en el mismo equipo. Prueba con esta petición.

> Abre la segunda lección de Aprendiendo Machin y dime qué ejercicio propone y qué fuente respalda la explicación.

Con el ejemplo, se abre **Aritmética de punteros y arreglos**. El ejercicio pide hallar el máximo de un arreglo sin usar corchetes. La fuente **[S2]** explica la aritmética de punteros.

Para probar sin iniciar sesión en un agente, abre la carpeta cargada en **Build a panel → Loaded folders → Try an action**. Elige cada acción, escribe `2` en `numero` cuando se solicite y pulsa **Run**. La insignia **MCP** del panel muestra el registro. La [guía de MCP para paneles](https://www.deska.dev/docs/panel-mcp) explica cómo se accede desde una tarea y cuándo se entrega cada lectura.

## Ejecutar la web localmente

Con Node.js 22 o posterior y npm, ejecuta desde la raíz del repositorio

```sh
npm ci
npm run dev -w frontend
```

Abre [localhost:3000](http://localhost:3000). Sin `NEXT_PUBLIC_API_URL` la web utiliza cursos de ejemplo. Para generar con los servicios reales, configura las variables públicas de [frontend/.env.example](frontend/.env.example) en `frontend/.env.local` y usa la API desplegada. La generación y las claves privadas pertenecen al backend.

Para validar el proyecto ejecuta `npm run typecheck`, `npm test` y `npm run lint -w frontend`. Las pruebas de [exportación y MCP](frontend/test/deska.test.ts) también se ejecutan por separado con `npm test -w frontend`.
