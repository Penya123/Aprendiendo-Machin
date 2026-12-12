---
name: Aprendiendo
description: Fichero de biblioteca para estudiar: cada curso es un cajón, cada lección una ficha con la clasificación del curso, sin numeración visible.
colors:
  suelo-archivero: "#e6e9ee"
  cartulina: "#ffffff"
  cartulina-gris: "#f2f4f7"
  tinta-pizarra: "#1b2436"
  tinta-tenue: "#525d75"
  linea: "#d3d9e2"
  linea-fuerte: "#97a3b6"
  cajon-azul-tinta: "#1f2a44"
  cajon-azul-claro: "#2a3859"
  cajon-tinta: "#e8ecf4"
  cajon-tinta-tenue: "#a9b4c9"
  renglon-azul: "#cfdaeb"
  rojo-sello: "#c4302b"
  rojo-sello-hondo: "#a2231f"
  rojo-sello-labio: "#7d1612"
  lapiz: "#8791a5"
  error: "#b42318"
  aviso-ambar: "#8a5a00"
  codigo-fondo: "#182238"
  codigo-tinta: "#e6ebf4"
typography:
  display:
    fontFamily: "Literata, 'Iowan Old Style', Georgia, serif"
    fontSize: "clamp(2.3rem, 1.4rem + 3.6vw, 4.1rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.012em"
  headline:
    fontFamily: "Literata, 'Iowan Old Style', Georgia, serif"
    fontSize: "1.7rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Literata, 'Iowan Old Style', Georgia, serif"
    fontSize: "1.35rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.012em"
  lectura:
    fontFamily: "Literata, 'Iowan Old Style', Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.75
  body:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
  dato:
    fontFamily: "'Courier Prime', 'Courier New', monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0.01em"
    fontFeature: "tnum"
  sello:
    fontFamily: "'Courier Prime', 'Courier New', monospace"
    fontSize: "0.8rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.06em"
  codigo:
    fontFamily: "'Atkinson Hyperlegible Mono', ui-monospace, 'SF Mono', Menlo, monospace"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  sm: "3px"
  md: "4px"
  lg: "6px"
  xl: "14px"
spacing:
  ficha-x: "20px"
  ficha-x-ancha: "32px"
  renglon: "36px"
  bloque: "40px"
  seccion: "56px"
components:
  button-sello:
    backgroundColor: "{colors.rojo-sello}"
    textColor: "{colors.cartulina}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "46px"
  button-sello-hover:
    backgroundColor: "{colors.rojo-sello-hondo}"
    textColor: "{colors.cartulina}"
  button-quiet:
    backgroundColor: "{colors.cartulina}"
    textColor: "{colors.tinta-pizarra}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "46px"
  button-sm:
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "38px"
  ficha:
    backgroundColor: "{colors.cartulina}"
    textColor: "{colors.tinta-pizarra}"
    rounded: "{rounded.lg}"
    padding: "20px 32px"
  cajon:
    backgroundColor: "{colors.cajon-azul-tinta}"
    textColor: "{colors.cajon-tinta}"
    rounded: "{rounded.xl}"
    padding: "28px 36px"
  sello-estado:
    textColor: "{colors.rojo-sello}"
    typography: "{typography.sello}"
    rounded: "{rounded.sm}"
    padding: "0.2em 0.55em"
  input-tema:
    backgroundColor: "{colors.cartulina}"
    textColor: "{colors.tinta-pizarra}"
    typography: "{typography.dato}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "56px"
  chip-idea:
    backgroundColor: "{colors.cartulina}"
    textColor: "{colors.tinta-pizarra}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "44px"
  cite-ref:
    textColor: "{colors.rojo-sello}"
    typography: "{typography.dato}"
    rounded: "2px"
    padding: "0.05em 0.3em"
---

# Design System: Aprendiendo

## Overview

**Creative North Star: "El fichero de biblioteca"**

Aprendiendo se estudia como se consulta un fichero de biblioteca. Cada curso es un cajón azul tinta que enmarca; cada lección, una ficha blanca con su número de clasificación a máquina (`PC.2` para la segunda lección de «Punteros en C», calculado por `src/lib/call-number.ts`); cada fuente, una ficha bibliográfica; y la actividad de los agentes, una tarjeta de préstamo con la hora de cada sello. El material manda: suelo gris acero de archivero, cartulina con renglones azules, raya roja que separa los datos del cuerpo y un sello de goma que entinta lo terminado.

El sistema funciona como un ciclorama: solo lo activo se ve completo. Una ficha lista tiene borde, sombra de cartulina y pestaña entintada; una ficha pendiente es un contorno punteado a lápiz, sin tinta ni sombra. La lectura larga vive en Literata sobre cartulina lisa, sin renglones ni ornamento. La interfaz habla en Atkinson Hyperlegible, y la máquina de escribir (Courier Prime) se reserva para lo que en una ficha real se teclea.

Rechaza el panel SaaS de tarjetas redondeadas y el libro crema con serif: nada de esquinas grandes en las fichas, nada de fondos crema, nada de rótulos en mayúsculas sobre los titulares.

**Key Characteristics:**
- Cajón azul tinta (oscuro en ambos temas) que contiene fichas blancas.
- Un solo color que se pulsa: el rojo de sello.
- Raya roja de cabecera de 2px en cada ficha con datos.
- Lo pendiente a lápiz y punteado; lo listo, entintado y sellado.
- Courier Prime solo para datos de ficha; Literata para leer y titular.
- Tema claro por defecto; el oscuro se activa con el interruptor y todos los colores usan `light-dark()`.

## Colors

Un archivero frío y metódico: grises acero, azul tinta y un único rojo de sello que concentra toda la atención.

### Primary
- **Rojo de sello** (#c4302b; oscuro #ff6f62): el único color que se pulsa. Botón principal, enlaces, anillo de foco, cursor de texto, `accent-color` de los radios, la raya de cabecera de cada ficha, las refs `[S1]`, la clasificación de la lección, la barra de progreso, los marcadores de lista de la lección, el subrayado del objetivo y el sello «Lista». Hover y pulsación en **rojo de sello hondo** (#a2231f; oscuro #ff9086). El tinte **rojo de sello suave** (#c4302b al 8 %) marca la opción elegida del quiz, el fondo de las refs y la cabecera de la ficha de práctica.
- **Labio del sello** (#7d1612; oscuro #a3231f): solo el borde inferior de 2px del botón principal.

### Secondary
- **Cajón azul tinta** (#1f2a44; oscuro #1b2742): la barra del sitio, el cajón de la portada y el frente del cajón del curso. Su variante **azul claro** (#2a3859) es el hover sobre el cajón. Texto sobre él en **tinta de cajón** (#e8ecf4) y **tinta de cajón tenue** (#a9b4c9), iguales en ambos temas.
- **Renglón azul** (#cfdaeb; oscuro #243350): los renglones de la ficha (cada 2.25rem) y los divisores entre filas de la tarjeta de préstamo y de actividad.

### Neutral
- **Suelo de archivero** (#e6e9ee; oscuro #0d121b): fondo de página.
- **Cartulina** (#ffffff; oscuro #171f2e): el cuerpo de toda ficha.
- **Cartulina gris** (#f2f4f7; oscuro #1e2738): fragmentos citados, pistas cerradas, código en línea, cabecera de tabla.
- **Tinta pizarra** (#1b2436; oscuro #e3e8f0) y **tinta tenue** (#525d75; oscuro #9da8bc): texto principal y secundario.
- **Línea** (#d3d9e2) y **línea fuerte** (#97a3b6): bordes de ficha y bordes de controles.
- **Lápiz** (#8791a5; oscuro #6f7a91): todo lo pendiente.
- **Código** (fondo #182238, tinta #e6ebf4): bloques `pre`, siempre oscuros, del azul del cajón.

### Estados
- **Correcto** usa la tinta azul del cajón (#1f2a44; oscuro #c9d6ea), con borde de 2px y su tinte al 6 %: nunca verde.
- **Error** (#b42318; oscuro #ff8a7e) y **aviso ámbar** (#8a5a00; oscuro #f0c062) solo aparecen en mensajes de error, campos `:user-invalid`, el sello «Falló» y los avisos «En revisión»/«Parcial», siempre con texto e icono.

### Named Rules
**The Sello Único Rule.** El rojo de sello es el único color que se pulsa y el que entinta lo terminado; si algo es rojo y no se puede pulsar, es una raya de cabecera, una ref o un sello.

**The Cajón Oscuro Rule.** El cajón es azul tinta en los dos temas; nunca se aclara para el modo claro ni se usa como fondo de lectura.

## Typography

**Display Font:** Literata (con `opsz` automático; fallback Iowan Old Style, Georgia), peso 600, para titulares y para toda la lectura larga.
**Body Font:** Atkinson Hyperlegible Next (fallback system-ui) para la interfaz, botones, opciones del quiz y texto corto.
**Label/Mono Fonts:** Courier Prime (400 y 700, fallback Courier New) para los datos de ficha; Atkinson Hyperlegible Mono para el código.

Todas se cargan con `next/font` en `src/app/layout.tsx`. Los titulares usan `text-wrap: balance`; los párrafos, `pretty`.

### Hierarchy
- **Display** (Literata 600, clamp(2.3rem, 1.4rem + 3.6vw, 4.1rem), 1.02, -0.012em, máx. 16ch): «¿Qué quieres aprender hoy?». El título del curso (clamp hasta 3.5rem, 1.06, 22ch) y el de la lección (clamp hasta 3.1rem, 1.1) son variantes del mismo rol.
- **Headline** (Literata 600, 1.7rem; 1.75rem en la portada; 1.5rem «Fichas del curso»): títulos de sección.
- **Title** (Literata 600, 1.35rem a 1.4rem): título de cada ficha del índice y de la ficha de práctica; 1.25rem medium para el enunciado del quiz.
- **Lectura** (Literata 400, 1.125rem, 1.75, máx. 68ch): el Markdown de la lección en `.prose-lesson`; subtítulos internos a 1.45, 1.2 y 1.05rem.
- **Body** (Atkinson 400, 1.0625rem, 1.55): interfaz.
- **Label** (Atkinson 400, 0.875rem, 1.4, tinta tenue): `.meta`, migas de pan y notas.
- **Dato** (Courier Prime 400, 0.875rem, 1.35, 0.01em, cifras tabulares): `.dato`.
- **Sello** (Courier Prime 700, 0.8rem, 1.1, 0.06em, mayúsculas): solo `.sello`.

### Named Rules
**The Máquina de Escribir Rule.** Courier Prime solo para lo que se teclea en una ficha: clasificación (`PC`, `PC.2`, «PC.1 a PC.3»), fechas, horas de la actividad, refs `[S1]`, contadores («1 de 2»), cabeceras de columna de la tarjeta de préstamo, pestañas de cursos y el campo del tema. Nunca para titulares, párrafos ni botones.

**The Mayúsculas del Sello Rule.** Las mayúsculas existen solo dentro de `.sello`, porque son las del sello de goma real; ningún rótulo, botón ni titular va en mayúsculas.

## Layout

Contenedor de `max-w-6xl` (72rem) con márgenes de 16px y 24px desde `sm`. La página se compone en bloques apilados con aire generoso: 56px entre la ficha de portada y la tarjeta de préstamo, 48px entre el frente del cajón y el índice, 56px entre secciones de la lección.

- **Fichas:** relleno de 20px en móvil y 32px desde `sm`; la lección larga sube a 40px. La cabecera de ficha usa 16px arriba y 10px abajo.
- **Renglones:** 36px (2.25rem); el texto sobre renglones fija `line-height: 2.25rem` para caer en la línea.
- **Columnas por contenedor:** el curso pasa a dos columnas (`1fr | 22rem`) con container query `@4xl`; la lección a `1fr | 19rem` con `@5xl`; la portada a `18rem | 1fr` en `lg`.
- **Lo fijo:** solo columnas laterales de consulta: el índice «En esta lección» (`@5xl:sticky`, top 24px) y la tarjeta de actividad del curso (`@4xl:sticky`). La barra del sitio no es fija.
- **Índice de fichas:** pestañas escalonadas como guías de fichero; la pestaña de la ficha *i* se desplaza `(i mod n) × (100% / n)`, con *n* = número de lecciones (máx. 4).
- Objetivos táctiles de al menos 44px (`min-h-11`).

## Elevation & Depth

Profundidad de cartulina: casi plano, con una única sombra corta que separa la ficha del suelo. El cajón no tiene sombra: es un marco de color.

**Shadow Vocabulary**
- **Sombra de ficha** (`0 1px 0 #1b24360f, 0 10px 22px -14px #1f2a4466`; oscuro `0 1px 0 #00000066, 0 10px 22px -14px #000000b3`): toda `.ficha`.
- **Labio del sello** (`0 2px 0 #7d1612`; oscuro `#a3231f`): solo `.btn-sello`; desaparece al pulsar (`0 0 0`) mientras el botón baja 1px.
- **Ficha señalada** (`0 0 0 2px` rojo de sello + sombra de ficha): la ficha bibliográfica que es `:target` al llegar desde una ref.

### Named Rules
**The Cartulina Rule.** Solo las fichas proyectan sombra, y siempre la misma; lo pendiente no tiene sombra.

**The Lápiz Rule.** Lo pendiente se dibuja a lápiz: borde punteado en línea fuerte o lápiz, sin relleno de cartulina, sin sombra, sin giro y en color lápiz. Solo lo activo o listo se entinta.

## Shapes

Esquinas apenas redondeadas, como cartulina cortada: 3px en chips, sellos y fragmentos; 4px en controles y botones; 6px en fichas, bloques de código y tablas; 14px solo en el cajón. Las pestañas del índice y de los cursos redondean solo las esquinas superiores. Bordes de 1px en fichas y controles; 2px para la raya de cabecera, el campo del tema, la ficha de práctica y la opción correcta. El sello lleva borde doble (2px + 1px interior) y gira -4°.

## Components

### Botones
Tacto de tecla: suben 1px al pasar el cursor y bajan 1px al pulsar (0.15s, `cubic-bezier(0.2, 0.8, 0.2, 1)`). Atkinson 700 a 1rem, 46px de alto (38px en `.btn-sm`, 56px en el de la portada).
- **Sello** (`.btn-sello`): rojo de sello con tinta blanca y labio de 2px; hover a rojo hondo. Una acción principal por zona: «Generar curso», «Empezar la lección 1», «Enviar respuestas», «Ver la práctica».
- **Discreto** (`.btn-quiet`): cartulina, borde de línea fuerte que pasa a tinta al pasar el cursor.
- **Deshabilitado:** opacidad 0.85 y cursor `progress` (solo mientras se envía).
- **Foco:** anillo de 2px en rojo de sello con 2px de separación, global en `:focus-visible`.

### Ficha
La unidad de todo. Cartulina, borde de línea de 1px, radio de 6px y sombra de ficha. Cuando lleva datos, abre con `.ficha-cabecera`: una franja con los datos a máquina (clasificación a la izquierda en rojo, contexto a la derecha en tinta tenue) cerrada por la raya roja de 2px. Variantes: ficha de lección (cabecera con `PC.n`), ficha bibliográfica (ref en rojo y dominio), pregunta del quiz (contador «1 de 2»), tarjeta de préstamo y de actividad (filas separadas por renglón azul, hora a máquina en rojo) y ficha de práctica (borde completo de 2px en rojo de sello, cabecera con tinte suave y el sello «Práctica»).

### Cajón
Marco azul tinta de 14px de radio que contiene fichas. En la portada, las pestañas de tus cursos asoman detrás y la ficha nueva sube al frente. En el curso, es el frente con el título, el resumen, el botón principal y un portaetiquetas (ficha con la clasificación a 3.2rem, la raya roja y el rango «PC.1 a PC.3») con su tirador.

### Sello de estado
`StatusBadge` sobre `.sello`: Courier 700 en mayúsculas, borde doble del color de su tinta, giro de -4° y opacidad 0.92. «Lista» en rojo de sello; «Falló» en error; «En revisión» y «Parcial» en ámbar; «En cola» y «En preparación» en `.lapiz` (punteado, sin giro, con spinner en la segunda). El resultado del quiz se sella con `.sella` en tinta del cajón si todo es correcto y en rojo si no.

### Índice de fichas
Guías de fichero: pestaña escalonada con la clasificación a máquina sobre una ficha con título en Literata, objetivo en tinta tenue y sello de estado. Abierta: pestaña en cartulina con texto rojo, la ficha sube 2px y el título pasa a rojo. Pendiente: pestaña y ficha punteadas a lápiz sobre el suelo.

### Campo del tema
Courier Prime a 1.15rem, borde de 2px en tinta y 56px de alto; con foco, el borde pasa a rojo de sello. Error solo tras interacción (`:user-invalid`): borde y tinte de error y mensaje con icono.

### Chips de ideas
Atkinson a 0.95rem, 44px de alto, radio de 3px, borde de línea fuerte; al pasar el cursor suben 1px y borde y texto pasan a rojo.

### Opciones del quiz
`fieldset` con radios nativos. Cada opción es una etiqueta con borde de 1px y radio de 4px; elegida, borde rojo y tinte de sello suave. Tras calificar: la correcta con borde de 2px en tinta del cajón y su tinte; la elegida errónea con borde y tinte de error; ambas con la palabra y su icono.

### Refs de cita
`a.cite-ref`: Courier 700 al 0.78em, elevada 0.28em, rojo de sello sobre tinte suave con radio de 2px; al pasar el cursor se invierte (fondo rojo, tinta blanca). Una ref sin fuente de la unidad no se muestra.

### Objetivo de la lección
«Al terminar podrás …» en Literata 1.2rem sobre renglón de 2.1rem; el objetivo en 600 con subrayado rojo de 2px que se traza una vez al cargar (0.9s, retraso 0.35s).

### Navegación
Barra del sitio en azul tinta con el portaetiquetas de la marca (marco de 2px con «Aprendiendo» en Literata sobre cartulina, que pasa a rojo al pasar el cursor) y el interruptor de tema (40px, hover a azul claro). Migas de pan en `.meta` con chevron. El índice de la lección es una lista de enlaces en tinta tenue que muestran borde de línea y cartulina al pasar el cursor. «Siguiente lección» es un bloque rojo de sello con labio; «Lección anterior», una ficha.

### Movimiento
Tres entradas, una sola vez y solo con `prefers-reduced-motion: no-preference`: la ficha principal sube desde el cajón (`.sube`, 2.5rem, 0.8s), el sello golpea (`.sella`, de escala 1.6 con desenfoque a 1, 0.45s, retraso 0.55s) y el objetivo se subraya. Curva común `cubic-bezier(0.16, 1, 0.3, 1)`. Con movimiento reducido, las transiciones se anulan.

**El cajón que se abre** (`.intro`, `IntroCajon`, 4.2s): al abrir la portada, un cajón de la pared se abre en 3D, sus fichas se pasan hacia delante una por una y de atrás sale la «Ficha nueva», que es el formulario real (`.sube`). Dos escenas comparten cámara, una por detrás de la ficha y otra con el frente del cajón por delante. Los tiempos cuelgan de `--intro-t`. Se salta con un clic, una tecla, el scroll o el botón «Saltar», y no aparece con movimiento reducido, al volver desde un curso ni con ancla. El estado vive en `<html data-intro>` (`src/lib/intro.ts`).

**Parallax del fichero** (`.px`, ligado a `scroll(root)` en los primeros 42vh; la placa del curso, en 55vh): solo se mueven las fichas, nunca el texto. En la portada, las pestañas y la ficha de atrás bajan 5rem (escala 0.96), la ficha intermedia baja 2.5rem, la ficha nueva sube 3rem para salir del cajón y el sello de fecha sube 2.5rem y crece a 1.3, como si se acercara. En el curso, la ficha de la etiqueta sube 3rem fuera de su portaetiquetas. Va en la variante `ligado-al-scroll` y con `prefers-reduced-motion: no-preference`. Cada efecto declara su línea de tiempo en `--linea` y su tramo en `--rango`: los navegadores con `animation-timeline` lo hacen nativo y en los demás (Firefox anterior a 159, Safari anterior a 26) `src/lib/scroll-fallback.ts` mueve las mismas animaciones.

**Portada larga y efectos de la app.** Pared de cajones al fondo de la portada (`.pared`, baja 7rem en 90vh). Historia fija (`.historia`, 400vh, solo desde 1024px, `view-timeline: --historia`): por tramos de `contain`, las fichas S1 a S3 llegan desde la derecha (2 a 20%), los renglones se escriben con `scale` (26 a 46%), brotan las citas, el sello «Revisada» se estampa (54 a 62%) y la ficha de práctica sube (74 a 86%); el paso activo queda a opacidad 1 y los demás a 0.4, y un riel rojo marca el avance. Respaldo: un hilo SVG rojo se dibuja de `[S1]` a la ficha bibliográfica y el fragmento se subraya. Cierre: tres fichas suben a su sitio. En la app, la cabecera es fija y gana sombra en 6rem de scroll, la lección tiene una barra roja de lectura de 3px, las fichas del índice, las fuentes y las prácticas entran 1.75rem desde abajo (`.entra`), y las páginas se deslizan 60px con `<ViewTransition>` según `nav-forward` o `nav-back`, con la cabecera anclada. Sin soporte o con movimiento reducido se ve el estado final, quieto.

## Do's and Don'ts

### Do:
- **Do** abrir cada ficha con datos con `.ficha-cabecera`: datos a máquina arriba y la raya roja de 2px debajo.
- **Do** usar la clasificación del curso de `callNumber(topic)` (`PC`), en Courier Prime y en rojo de sello; las posiciones de las lecciones son internas. Mostrar cantidad disponible, sin ratios ni etiquetas de curso completo/parcial.
- **Do** dibujar lo pendiente con `.lapiz` o borde punteado en línea fuerte, sin sombra.
- **Do** marcar «correcto» con la tinta del cajón (#1f2a44), nunca en verde.
- **Do** definir cada color nuevo con `light-dark()` en `:root` y exponerlo en `@theme inline`.
- **Do** mantener la lectura larga en Literata a 1.125rem con interlínea de 1.75 y 68ch sobre cartulina lisa.
- **Do** usar `.renglones` solo en textos cortos (la entradilla de la portada), con `line-height: 2.25rem`.

### Don't:
- **Don't** usar el rojo de sello para decorar: solo acciones, foco, refs, rayas de cabecera, clasificación y sellos.
- **Don't** poner Courier Prime en titulares, párrafos, botones u opciones del quiz.
- **Don't** escribir rótulos, botones ni titulares en mayúsculas; las mayúsculas son exclusivas de `.sello`.
- **Don't** poner rótulos pequeños sobre los titulares (eyebrows): la clasificación vive en la cabecera de la ficha, no encima del h1.
- **Don't** redondear las fichas más de 6px ni el cajón más de 14px.
- **Don't** añadir sombras distintas de la sombra de ficha, ni el labio del sello fuera de `.btn-sello` y de «Siguiente lección».
- **Don't** poner renglones bajo la lección larga ni fondos crema.
- **Don't** fijar en pantalla nada más que las columnas laterales de consulta.
