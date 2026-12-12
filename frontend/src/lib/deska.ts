import type { DeskaCourse, DeskaLesson } from "@deskathon/contracts";
// El lector es una carpeta autónoma. La web puede comprobar el archivo con el mismo validador sin SDK.
import { MAX_FILE_BYTES, validCourse } from "../../../deska-panel/course.js";
import type { Api } from "./api-client";
import { callNumber } from "./call-number";

export class DeskaExportError extends Error {}

export async function exportDeskaCourse(
  api: Pick<Api, "getCourse" | "getUnit">,
  courseId: string,
  demo: boolean,
): Promise<DeskaCourse> {
  const course = await api.getCourse(courseId);
  const ready = course.units.filter((unit) => unit.status === "ready");
  if (course.id !== courseId || !ready.length) throw new DeskaExportError("No hay lecciones listas para exportar.");

  const lessons = await Promise.all(
    ready.map(async ({ id, position }): Promise<DeskaLesson> => {
      const unit = await api.getUnit(id);
      const { title, objective, lessonMarkdown, exampleMarkdown, exercise } = unit;
      if (
        unit.id !== id || unit.courseId !== courseId || unit.position !== position ||
        unit.status !== "ready" || !lessonMarkdown || !exampleMarkdown || !exercise
      ) {
        throw new DeskaExportError("La lección cambió durante la exportación. Actualiza el índice y vuelve a intentarlo.");
      }

      // Lista explícita de campos. Las respuestas, los intentos y los refuerzos son privados.
      const refs = new Map(unit.sources.map((source) => [source.id, source.ref]));
      return {
        position, title, objective, lessonMarkdown, exampleMarkdown,
        exercise: { prompt: exercise.prompt, hints: exercise.hints, solution: exercise.solution },
        sources: unit.sources.map(({ ref, title, url }) => ({ ref, title, url })),
        citations: unit.citations.map(({ sourceId, claim, excerpt }) => {
          const ref = refs.get(sourceId);
          if (!ref) throw new DeskaExportError(`Falta la fuente de una cita en la lección ${position}.`);
          return { ref, claim, excerpt };
        }),
      };
    }),
  );

  const result: DeskaCourse = {
    format: "aprendiendo-machin",
    version: 1,
    demo,
    title: course.title || course.topic,
    callNumber: callNumber(course.topic),
    lessons: lessons.sort((a, b) => a.position - b.position),
  };
  if (!validCourse(result)) throw new DeskaExportError("El contenido del curso no cumple el formato del lector de Deska.");
  return result;
}

export function downloadDeskaCourse(course: DeskaCourse) {
  const file = new Blob([JSON.stringify(course)], { type: "application/json" });
  if (file.size > MAX_FILE_BYTES) throw new DeskaExportError("El archivo supera el límite de 2 MiB del lector.");
  const link = document.createElement("a");
  const slug = course.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 64).replace(/-$/, "");
  link.download = `aprendiendo-${slug || "curso"}${course.demo ? "-demo" : ""}.json`;
  link.href = URL.createObjectURL(file);
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Algunos navegadores inician la descarga después de que termina el evento.
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }
}
