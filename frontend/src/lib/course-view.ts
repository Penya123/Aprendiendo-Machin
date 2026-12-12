import type { UnitSummary, WorkflowStep } from "./contracts";

export const approvedUnits = (units: UnitSummary[]) => units.filter(unit => unit.status === "ready").sort((a, b) => a.position - b.position);

/** Las posiciones solo ordenan; los vecinos son las lecciones aprobadas, aunque existan huecos. */
export function lessonNeighbors(units: UnitSummary[], unitId: string) {
  const ready = approvedUnits(units);
  const index = ready.findIndex(unit => unit.id === unitId);
  return index < 0 ? { prev: undefined, next: undefined } : { prev: ready[index - 1], next: ready[index + 1] };
}

/** Nunca renderizar mensajes de diagnóstico del servidor en la actividad del alumno. */
export const ACTIVITY_LABEL: Record<WorkflowStep, string> = {
  plan: "Preparando el plan del curso", research: "Buscando fuentes", draft: "Redactando contenido",
  review: "Revisando contenido", save: "Guardando contenido", retry: "Preparando contenido",
  error: "Preparando contenido", grade: "Revisando tus respuestas", reinforce: "Preparando una práctica",
};

export const availableLessons = (count: number) => count === 1 ? "1 lección disponible" : `${count} lecciones disponibles`;
