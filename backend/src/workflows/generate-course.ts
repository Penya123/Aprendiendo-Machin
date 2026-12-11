import type { Lesson, Review, WorkflowAgent, WorkflowStep } from "@deskathon/contracts";
import type { Agents, AgentSource, UnitContext } from "../agents/types";
import type { CourseRepository } from "../db/repositories/courses";
import type { EventRepository } from "../db/repositories/events";
import type { RetrievedSource, UnitRepository } from "../db/repositories/units";
import { findUnknownRefs } from "../lib/citations";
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

/** Rondas automáticas de corrección antes de dejar la unidad en needs_review. */
const MAX_REVISIONS = 1;

const isPending = (status: string) => status === "queued" || status === "generating";

/** Planea el índice y encola una generación por unidad. Se puede repetir sin duplicar nada. */
export async function planCourse(courseId: string, deps: WorkflowDeps): Promise<void> {
  const { agents, courses, units, events, queue } = deps;
  const course = await courses.findForWorkflow(courseId);
  if (!course || !isPending(course.status)) return;
  await courses.markGenerating(courseId);

  if ((await units.listByCourse(courseId)).length === 0) {
    await events.add({
      courseId,
      agent: "designer",
      step: "plan",
      message: `Planeando un índice de ${course.lessonCount} lecciones`,
    });
    const plan = await agents.plan(course);
    if (plan.units.length !== course.lessonCount) {
      throw new Error(`El plan trae ${plan.units.length} unidades y se pidieron ${course.lessonCount}`);
    }
    await courses.savePlan(courseId, plan);
    await events.add({ courseId, agent: "system", step: "save", message: "Índice guardado" });
  }

  // En orden: la primera lección entra primero a la cola.
  for (const unit of await units.listByCourse(courseId)) {
    if (isPending(unit.status)) await queue.enqueue({ type: "unit", unitId: unit.id });
  }
  await courses.settle(courseId); // por si ya estaban todas terminadas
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

  const context: UnitContext = {
    topic: unit.course.topic,
    level: unit.course.level,
    title: unit.title,
    objective: unit.objective,
    outline: (await units.listByCourse(unit.courseId)).map((item) => item.title),
  };

  const sources: RetrievedSource[] = [];
  async function research(missingEvidence: string | null) {
    await log("researcher", "research", `Buscando ${missingEvidence ? "más " : ""}fuentes para ${lesson}`);
    const { query, results } = await agents.research({ unit: context, missingEvidence });
    const before = sources.length;
    for (const result of results) {
      if (!/^https?:\/\//i.test(result.url) || sources.some((source) => source.url === result.url)) continue;
      sources.push({ ...result, query, ref: `S${sources.length + 1}` });
    }
    const added = sources.length - before;
    await log(
      "researcher",
      "research",
      added === 1 ? `1 fuente encontrada para ${lesson}` : `${added} fuentes encontradas para ${lesson}`,
    );
  }

  await research(null);
  if (sources.length === 0) await research(unit.objective);
  if (sources.length === 0) throw new Error("La búsqueda no devolvió fuentes");

  const forAgents = (): AgentSource[] => sources.map(({ query: _query, ...source }) => source);
  let revision: { draft: Lesson; review: Review } | null = null;

  for (let round = 0; ; round += 1) {
    await log("designer", "draft", round === 0 ? `Redactando ${lesson}` : `Corrigiendo ${lesson}`);
    const draft: Lesson = await agents.draft({ unit: context, sources: forAgents(), revision });

    await log("reviewer", "review", `Comprobando ${lesson} con sus fuentes`);
    const review = withCitationCheck(
      await agents.review({ unit: context, draft, sources: forAgents() }),
      findUnknownRefs(draft, sources),
    );

    if (review.approved || round >= MAX_REVISIONS) {
      const status = review.approved ? "ready" : "needs_review";
      await units.saveContent(unitId, { status, lesson: draft, sources, review });
      await log(
        "system",
        "save",
        review.approved
          ? `Lección ${unit.position} lista`
          : `Lección ${unit.position} guardada con observaciones del Revisor`,
      );
      return settleCourse(unit.courseId, deps);
    }

    await log("reviewer", "review", `El Revisor pidió correcciones en ${lesson}`);
    await units.setRevisionRound(unitId, round + 1);
    if (review.needsMoreEvidence) await research(review.missingEvidence ?? unit.objective);
    revision = { draft, review };
  }
}

/** Una cita a una fuente inexistente impide aprobar, diga lo que diga el Revisor. */
function withCitationCheck(review: Review, unknownRefs: string[]): Review {
  if (unknownRefs.length === 0) return review;
  return {
    ...review,
    approved: false,
    corrections: [
      ...review.corrections,
      {
        target: "citations",
        issue: `Cita fuentes que no existen: ${unknownRefs.join(", ")}`,
        suggestion: "Usa solo los ref de las fuentes recibidas.",
      },
    ],
  };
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
