import { planSchema, type Lesson, type Review, type WorkflowAgent, type WorkflowStep } from "@deskathon/contracts";
import { LessonEvidenceError, type LessonInput } from "../agents";
import { mergeResearch } from "../agents/examples/lesson-flow";
import type { CourseRepository } from "../db/repositories/courses";
import type { EventRepository } from "../db/repositories/events";
import type { UnitRepository } from "../db/repositories/units";
import type { Agents } from "./agents";
import type { JobQueue } from "./queue";

export interface WorkflowDeps {
  agents: Agents;
  courses: Pick<
    CourseRepository,
    "findForWorkflow" | "markGenerating" | "savePlan" | "fail" | "settle"
  >;
  units: Pick<
    UnitRepository,
    "findForWorkflow" | "listByCourse" | "markGenerating" | "setRevisionRound" | "saveContent" | "fail"
  >;
  events: Pick<EventRepository, "add">;
  queue: JobQueue;
}

/** Rondas automáticas de corrección antes de dejar la unidad en needs_review (oculta al alumno). */
const MAX_REVISIONS = 2;

const isPending = (status: string) => status === "queued" || status === "generating";

/** Planea el índice y encola una generación por unidad. Se puede repetir sin duplicar nada. */
export async function planCourse(courseId: string, deps: WorkflowDeps): Promise<void> {
  const { agents, courses, units, events, queue } = deps;
  const course = await courses.findForWorkflow(courseId);
  if (!course || !isPending(course.status)) return;
  await courses.markGenerating(courseId);

  if ((await units.listByCourse(courseId)).length === 0) {
    const input = { topic: course.topic, level: course.level };
    await events.add({ courseId, agent: "researcher", step: "research",
      message: "Buscando temarios, conceptos y prerrequisitos" });
    const research = await agents.investigarTemario(input);
    await events.add({
      courseId,
      agent: "designer",
      step: "plan",
      message: `Planeando el índice con ${research.sources.length} fuentes`,
    });
    const plan = planSchema.parse(await agents.planear({ ...input, sources: research.sources }));
    await courses.savePlan(courseId, plan);
    await events.add({ courseId, agent: "system", step: "save", message: "Índice guardado" });
  }

  // Una lección a la vez: cada unidad encola la siguiente al terminar (enqueueNextUnit).
  // Así no se rebasa el límite de peticiones por minuto de AI Gateway.
  const first = (await units.listByCourse(courseId)).find((unit) => isPending(unit.status));
  if (first) await queue.enqueue({ type: "unit", unitId: first.id });
  await courses.settle(courseId); // por si ya estaban todas terminadas
}

/** Encola la siguiente lección pendiente del curso, en orden de posición. */
export async function enqueueNextUnit(
  courseId: string,
  { units, queue }: Pick<WorkflowDeps, "units" | "queue">,
): Promise<void> {
  const next = (await units.listByCourse(courseId)).find((unit) => unit.status === "queued");
  if (next) await queue.enqueue({ type: "unit", unitId: next.id });
}

/** Investiga, redacta, revisa y guarda una unidad. */
export async function generateUnit(unitId: string, deps: WorkflowDeps): Promise<void> {
  const { agents, units, events } = deps;
  const unit = await units.findForWorkflow(unitId);
  if (!unit) return;
  if (!isPending(unit.status)) return settleCourse(unit.courseId, deps);
  await units.markGenerating(unitId);

  const lesson = `la lección ${unit.position}`;
  const log = (agent: WorkflowAgent, step: WorkflowStep, message: string) =>
    events.add({ courseId: unit.courseId, unitId, agent, step, message });

  const input: LessonInput = {
    topic: unit.course.topic,
    level: unit.course.level,
    title: unit.title,
    objective: unit.objective,
  };

  await log("researcher", "research", `Buscando fuentes para ${lesson}`);
  let research = await agents.investigar(input);
  await log("researcher", "research", `${countSources(research.sources.length)} para ${lesson}`);

  let previousLesson: Lesson | undefined;
  let previousReview: Review | undefined;

  for (let round = 0; ; round += 1) {
    await log("designer", "draft", round === 0 ? `Redactando ${lesson}` : `Corrigiendo ${lesson}`);
    let draft: Lesson;
    let review: Review;
    try {
      draft = await agents.redactar({ ...input, sources: research.sources, previousLesson, review: previousReview });
      await log("reviewer", "review", `Comprobando ${lesson} con sus fuentes`);
      review = await agents.revisar({ ...input, lesson: draft, sources: research.sources });
      if (!review.approved) await log("reviewer", "review", `El Revisor encontró observaciones en ${lesson}`);
    } catch (error) {
      if (!(error instanceof LessonEvidenceError)) throw error;
      // Citas inválidas: las detecta la app, no el Revisor. Cuentan como una ronda.
      draft = error.lesson;
      review = {
        approved: false,
        needsMoreEvidence: false,
        missingEvidence: null,
        corrections: error.corrections,
      };
      await log("system", "review", `Hay citas sin respaldo válido en ${lesson}`);
    }

    if (review.approved || round >= MAX_REVISIONS) {
      const status = review.approved ? "ready" : "needs_review";
      await units.saveContent(unitId, { status, lesson: draft, sources: research.sources, review });
      await log(
        "system",
        "save",
        review.approved
          ? `Lección ${unit.position} lista`
          : `Lección ${unit.position} guardada con observaciones pendientes`,
      );
      await settleCourse(unit.courseId, deps);
      return enqueueNextUnit(unit.courseId, deps);
    }

    await units.setRevisionRound(unitId, round + 1);
    if (review.needsMoreEvidence) {
      await log("researcher", "research", `Buscando más fuentes para ${lesson}`);
      try {
        const before = research.sources.length;
        const additional = await agents.investigar({ ...input, missingEvidence: review.missingEvidence });
        research = mergeResearch(research, additional);
        const added = research.sources.length - before;
        await log("researcher", "research", `${countSources(added, "nueva")} para ${lesson}`);
      } catch (error) {
        // La corrección sigue con las fuentes que ya había: no se pierde el borrador.
        console.error("Falló la búsqueda adicional:", error instanceof Error ? error.stack : error);
        await log("researcher", "research", `No se encontró más evidencia para ${lesson}`);
      }
    }
    previousLesson = draft;
    previousReview = review;
  }
}

function countSources(count: number, adjective = "encontrada"): string {
  return count === 1 ? `1 fuente ${adjective}` : `${count} fuentes ${adjective}s`;
}

export async function settleCourse(
  courseId: string,
  { courses, events }: Pick<WorkflowDeps, "courses" | "events">,
): Promise<void> {
  const status = await courses.settle(courseId);
  if (!status) return;
  const message = {
    ready: "Curso completo",
    partial: "Curso terminado con lecciones pendientes de revisión",
    failed: "No se pudo generar el curso",
  }[status as "ready" | "partial" | "failed"];
  await events.add({ courseId, agent: "system", step: status === "failed" ? "error" : "save", message });
}
