---
version: 1
slug: "src-app"
primary_target: "src/app"
related_targets: ["src/components"]
---

# Surface brief: toda la app (portada, curso, lección, quiz, refuerzo)

Scope: frontend/src/app y frontend/src/components. Mode: read (la lección manda; la portada lleva energía de presentación para el video del jurado).
Audience: autodidacta hispanohablante a diario; jurado del Deskathon en un video de 2 min.
Job: escribir un tema, leer la lección, abrir la fuente de cada idea, contestar el quiz, practicar el error.
Constraints: nombre «Aprendiendo»; tema claro por defecto con interruptor; contenido, rutas y contratos sin cambios; nada de HTML crudo en Markdown.
Avoid (usuario): que parezca plantilla; que no luzca en video.

## Direction contract

THESIS: Aprendiendo es un fichero de biblioteca: cada curso es un cajón, cada lección una ficha con su número de clasificación, cada fuente una ficha bibliográfica y la actividad de los agentes una tarjeta de préstamo con sellos. Rechaza el panel SaaS de tarjetas redondeadas y el libro crema con serif.

OWN-WORLD: suelo gris acero de archivero (#e9ecef), cajón azul tinta (#1f2a44) que enmarca, fichas blancas con renglones azul claro (#c9d6ea) y la raya roja de encabezado (#c4302b). El rojo de sello es el único color que se pulsa y el que marca estados. Literata para leer y titular; Courier Prime solo para datos de ficha (clasificación, fechas, refs, horas); Atkinson Hyperlegible Next para la interfaz. Guías de fichero con pestañas escalonadas para navegar lecciones.

STORY: entiende que escribe un tema y recibe un cajón con tres fichas; cree que cada idea tiene respaldo porque ve la ficha bibliográfica; abre la lección, verifica una fuente, contesta el quiz y, si falla, recibe una ficha nueva sellada para practicar.

FIRST VIEWPORT: barra de cajón azul tinta con «Aprendiendo»; debajo, el cajón abierto ocupa el ancho del contenido: detrás asoman las pestañas de tus cursos (enlaces reales) y al frente la ficha nueva con la raya roja, número «Ficha nueva», h1 «¿Qué quieres aprender hoy?», el campo y el botón rojo «Generar curso» dentro de la ficha, y el sello con la fecha de hoy.

FORM: fichero de biblioteca, candidato 4 de mi lista de la tanda 3 (asignado por el sorteo), seed:53b6a5e5145b946f. Raise de ciclorama: solo lo activo se ve completo; lo pendiente va en lápiz punteado.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
