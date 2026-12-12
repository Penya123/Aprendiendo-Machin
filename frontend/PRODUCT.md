# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Una persona autodidacta, de habla hispana, que quiere aprender un tema concreto («Punteros en C», «Probabilidad condicional») y estudia en sesiones cortas, a diario, desde el navegador del portátil o del móvil. Su trabajo: escribir el tema, leer lecciones, comprobar de dónde sale cada afirmación, practicar y corregir sus errores.

Público secundario confirmado: el jurado del Deskathon, que evalúa el producto con un video de hasta 2 minutos y el código. La interfaz debe entenderse al primer vistazo en ese video.

## Product Purpose

Aprendiendo convierte un tema o materia y un nivel opcional (Principiante por defecto, Intermedio o Avanzado) en un curso con ejemplos, ejercicios, quiz y fuentes reales. El Investigador delimita el temario antes del índice; el Diseñador decide entre 1 y 20 lecciones según la evidencia y el nivel. Éxito: la persona termina una lección, confía en lo que leyó porque puede abrir la fuente, y recibe una práctica de refuerzo cuando falla una pregunta.

## Positioning

Tres agentes preparan el curso (Investigador, Diseñador, Revisor): cada afirmación clave enlaza al fragmento literal de la fuente que la respalda, y el error del alumno en el quiz genera una práctica nueva dentro del mismo curso. La actividad mostrada corresponde a acciones reales registradas (`workflow_events`), no a animaciones de relleno.

## Operating Context

Generación en segundo plano: antes del índice se muestra «Preparando el plan del curso»; después, «El plan inicial contempla hasta N lecciones», con el tamaño original conservado aunque haya fusiones. Una barra de carga al pie de la ventana dice en una frase sencilla qué está pasando, sin agentes ni horas, y las fichas son solo de lecciones aprobadas conforme aparecen (sondeo cada 2 s). Una lección fallida no detiene las siguientes. Al terminar se muestran título, «N lecciones disponibles», «Empezar» y las fichas, sin numeración, ratios ni distinción completo/parcial. La navegación recorre las aprobadas aunque existan huecos internos. Sin aprobadas: «No pudimos generar un curso sobre este tema». Los estados y motivos permanecen internos para diagnóstico. Sin backend, el frontend corre en modo demo con datos de ejemplo locales.

## Capabilities and Constraints

- Next.js App Router + Tailwind 4 en `frontend/`; tipos de `@deskathon/contracts`.
- Markdown generado sin HTML crudo (`react-markdown` + `remark-gfm`, `skipHtml`). Marcas `[S1]` enlazadas a la fuente u ocultas si no existen.
- Navegadores actuales; funciones Baseline Widely available o con fallback (Modern Web Guidance).
- Interfaz en español.
- Sin cuentas: sesión anónima; los cursos recientes se recuerdan en el navegador.

## Brand Commitments

- Nombre: «Aprendiendo».
- Tema claro por defecto, con interruptor al modo oscuro guardado en `localStorage`.
- Fuera de eso, libertad visual total (confirmado por el usuario).

## Evidence on Hand

Contenido real del modo demo en `frontend/src/lib/fixtures/` (curso «Punteros en C» con lecciones, citas y quiz). No hay testimonios, métricas de uso ni logotipos de terceros: no inventarlos.

## Product Principles

1. La fuente siempre a un clic: la confianza se gana mostrando de dónde sale cada idea.
2. El error es material de estudio: fallar abre una práctica, no un reproche.
3. Mostrar el trabajo real de los agentes, nunca teatro.
4. Leer primero: la lección es el centro; todo lo demás acompaña.

## Accessibility & Inclusion

Teclado completo, foco visible, estados con texto además de color, `prefers-reduced-motion` respetado, lectura cómoda en móvil.
