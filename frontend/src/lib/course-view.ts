import type { UnitSummary, WorkflowStep } from "./contracts";

export const approvedUnits = (units: UnitSummary[]) => units.filter(unit => unit.status === "ready").sort((a, b) => a.position - b.position);

/** Las posiciones solo ordenan; los vecinos son las lecciones aprobadas, aunque existan huecos. */
export function lessonNeighbors(units: UnitSummary[], unitId: string) {
  const ready = approvedUnits(units);
  const index = ready.findIndex(unit => unit.id === unitId);
  return index < 0 ? { prev: undefined, next: undefined } : { prev: ready[index - 1], next: ready[index + 1] };
}

/** Nunca renderizar mensajes de diagnóstico del servidor en la barra de carga: solo frases para cualquier persona. */
export const ACTIVITY_LABEL: Record<WorkflowStep, string> = {
  plan: "Organizando tu curso", research: "Reuniendo información", draft: "Escribiendo las lecciones",
  review: "Revisando que todo esté bien", save: "Guardando lo que ya está listo", retry: "Preparando contenido",
  error: "Preparando contenido", grade: "Revisando tus respuestas", reinforce: "Preparando una práctica",
};

export const availableLessons = (count: number) => count === 1 ? "1 lección disponible" : `${count} lecciones disponibles`;
