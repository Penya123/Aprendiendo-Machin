"use client";

import { useLayoutEffect } from "react";
import type { CourseResponse } from "@/lib/contracts";
import { ACTIVITY_LABEL } from "@/lib/course-view";

/**
 * Barra de carga al pie de la ventana mientras se prepara el curso. Dice en una frase qué está
 * pasando, sin agentes, horas ni pasos internos. No hay porcentaje: no se conoce de antemano.
 */
export function GenerationProgress({ course }: { course: CourseResponse }) {
  const label = ACTIVITY_LABEL[course.events.at(-1)?.step ?? "plan"];

  // Reserva sitio bajo el pie de página. Un atributo y no :has(): Next conserva en el DOM las
  // páginas ocultas, y esta barra seguiría contando desde otra pantalla.
  useLayoutEffect(() => {
    document.body.dataset.cargando = "";
    return () => {
      delete document.body.dataset.cargando;
    };
  }, []);

  return <section aria-label="Preparando tu curso" className="barra-carga">
    <progress id="course-progress" aria-labelledby="course-progress-label" className="progress-bar" />
    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-baseline justify-between gap-x-6 px-4 py-3 sm:px-6">
      <p id="course-progress-label" className="font-bold text-ink">
        <span key={label} className="barra-carga-texto">{label}…</span>
      </p>
      <p className="text-sm text-ink-muted">Puedes salir: tu curso se seguirá preparando.</p>
    </div>
  </section>;
}
