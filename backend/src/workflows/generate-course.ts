import { planSchema, type WorkflowAgent, type WorkflowStep } from "@deskathon/contracts";
import { LessonEvidenceError, NoEvidenceError, type LessonInput, type LessonResearch } from "../agents";
import { firstLessonResearch } from "../agents/first-lesson-evidence";
import { mergeResearch } from "../agents/examples/lesson-flow";
import type { CourseRepository } from "../db/repositories/courses";
import type { EventRepository } from "../db/repositories/events";
import type { UnitRepository, WorkflowUnit } from "../db/repositories/units";
import type { Agents } from "./agents";
import { afterRejection, appRejection, parseState, rejectionReason, type LessonState } from "./lesson-state";
import type { JobQueue } from "./queue";

export interface WorkflowDeps {
  agents: Agents;
  courses: Pick<
    CourseRepository,
    "findForWorkflow" | "markGenerating" | "savePlan" | "loadResearch" | "saveResearch" | "fail" | "settle"
  >;
  units: Pick<
    UnitRepository,
    "findForWorkflow" | "listByCourse" | "markGenerating" | "loadDraft" | "saveDraft" | "publish" | "fail"
  >;
  events: Pick<EventRepository, "add">;
  queue: JobQueue;
}

const isTerminal = (status: string) => status === "ready" || status === "failed";
const isPending = (status: string) => status === "queued" || status === "generating";

/** Planea el índice y encola la primera lección pendiente. Se puede repetir sin duplicar nada. */
export async function planCourse(courseId: string, deps: WorkflowDeps): Promise<void> {
  const { agents, courses, units, events, queue } = deps;
  const course = await courses.findForWorkflow(courseId);
  if (!course || !isPending(course.status)) return;
  await courses.markGenerating(courseId);

  if ((await units.listByCourse(courseId)).length === 0) {
    const input = { topic: course.topic, level: course.level };
    let research = await courses.loadResearch(courseId);
    if (!research) {
      await events.add({ courseId, agent: "researcher", step: "research",
        message: "Buscando temario y explicaciones de los conceptos de entrada" });
      research = await agents.investigarTemario(input);
      await courses.saveResearch(courseId, research);
    }
    await events.add({
      courseId,
      agent: "designer",
      step: "plan",
      message: `Planeando el índice con ${research.sources.length} fuentes`,
    });
    const planned = await agents.planear({ ...input, sources: research.sources });
    const plan = planSchema.parse(planned);
    const reusable = firstLessonResearch({ ...planned, ...plan }, research);
    await courses.savePlan(courseId, plan, reusable);
    await events.add({ courseId, agent: "system", step: "save", message: "Índice guardado" });
  }

  // Una lección a la vez por curso, conservando la entrega progresiva.
  // La cuota de AI Gateway se comparte entre cursos en agents/model.ts.
  await advanceCourse(courseId, deps);
}

/**
 * Único lugar que decide qué sigue: encola la primera lección sin aprobar o cierra el curso.
 * Parte de lo guardado, así que repetirlo tras un fallo o un reinicio no salta ni duplica lecciones.
 */
export async function advanceCourse(courseId: string, deps: WorkflowDeps): Promise<void> {
  const { courses, events, units, queue } = deps;
  const course = await courses.findForWorkflow(courseId);
  if (!course || !isPending(course.status)) return;
  const next = (await units.listByCourse(courseId)).find((unit) => !isTerminal(unit.status));
  if (next) {
    await queue.enqueue({ type: "unit", unitId: next.id });
    return;
  }
  const status = await courses.settle(courseId);
  if (!status) return;
  await events.add({ courseId, agent: "system", step: "save",
    message: status === "ready" ? "Curso completo" : "Curso terminado con objetivos sin cubrir" });
}

type ClosingUnit = Pick<WorkflowUnit, "id" | "courseId" | "position" | "title" | "objective">;

export const technicalReason = ({ title, objective }: Pick<WorkflowUnit, "title" | "objective">) =>
  `No se pudo generar la lección «${title}» por un problema técnico. Objetivo sin cubrir: ${objective}`;

/** Registra un fallo terminal y avanza. Repetirlo tras un reinicio no borra el motivo original. */
export async function failUnit(
  unit: ClosingUnit,
  reason: string,
  deps: WorkflowDeps,
): Promise<void> {
  if (await deps.units.fail(unit.id, reason)) {
    await deps.events.add({ courseId: unit.courseId, unitId: unit.id,
      agent: "system", step: "error", message: reason });
  }
  await advanceCourse(unit.courseId, deps);
}

/**
 * Genera una lección desde su paso pendiente. Cada paso se guarda antes de seguir: un error técnico
 * se propaga a la cola y la siguiente entrega repite solo ese paso, con las mismas fuentes y borrador.
 */
export async function generateUnit(
  unitId: string,
  deps: WorkflowDeps,
  onProgress: () => void = () => {},
): Promise<void> {
  const { agents, courses, units, events } = deps;
  const unit = await units.findForWorkflow(unitId);
  if (!unit) return; // absorbida por otra lección
  const course = await courses.findForWorkflow(unit.courseId);
  if (!course || !isPending(course.status)) return;
  const index = await units.listByCourse(unit.courseId);
  // Orden estricto. También completa el avance si falló justo después de publicar esta lección.
  if (index.find(({ status }) => !isTerminal(status))?.id !== unitId || isTerminal(unit.status)) {
    return advanceCourse(unit.courseId, deps);
  }
  await units.markGenerating(unitId);

  const lesson = `la lección ${unit.position}`;
  const log = (agent: WorkflowAgent, step: WorkflowStep, message: string) =>
    events.add({ courseId: unit.courseId, unitId, agent, step, message });
  const input: LessonInput = {
    topic: unit.course.topic,
    level: unit.course.level,
    title: unit.title,
    objective: unit.objective,
    uncoveredObjectives: index.filter(other => other.position < unit.position && other.status === "failed").map(other => other.objective),
  };
  const following = index.find(
    ({ position, status }) => position === unit.position + 1 && status === "queued",
  );

  let state = parseState(await units.loadDraft(unitId));
  if (state.phase === "merge" && state.absorbedUnitId !== following?.id) state = { ...state, next: "close" };
  const save = async (changes: Partial<LessonState>) => {
    const updated = { ...state, ...changes };
    await units.saveDraft(unitId, updated, updated.corrections);
    state = updated;
    onProgress();
  };
  const reject = async (rejection: Parameters<typeof afterRejection>[1]) => {
    const { phase } = state;
    await save(afterRejection(state, rejection, following?.id ?? null));
    await log("system", "review", rejectionReason(rejection.review));
    if (state.phase === phase || state.next === "close") return;
    await log("designer", "draft", state.phase === "compact"
      ? `Simplificando ${lesson} a lo que respaldan sus fuentes`
      : `Combinando ${lesson} con la siguiente`);
  };

  for (;;) {
    const merged = state.phase === "merge" ? following! : null;
    const scope = {
      compact: state.phase === "compact",
      mergeWith: merged && { title: merged.title, objective: merged.objective },
    };
    switch (state.next) {
      case "research": {
        const { research, review } = state;
        await log("researcher", "research", review ? `Buscando más fuentes para ${lesson}` : `Buscando fuentes para ${lesson}`);
        let found: LessonResearch;
        try {
          found = await agents.investigar(researchInput(input, state, merged));
        } catch (error) {
          if (!(error instanceof NoEvidenceError)) throw error;
          await log("researcher", "research", `No se encontró más evidencia para ${lesson}`);
          if (research) await save({ next: "draft" });
          else await reject({ lesson: null, review: appRejection([], unit.objective) });
          break;
        }
        const all = research ? mergeResearch(research, found) : found;
        await save({ research: all, next: "draft" });
        await log("researcher", "research",
          `${countSources(all.sources.length - (research?.sources.length ?? 0), research ? "nueva" : "encontrada")} para ${lesson}`);
        break;
      }
      case "draft": {
        await log("designer", "draft", state.corrections === 0 ? `Redactando ${lesson}` : `Corrigiendo ${lesson}`);
        try {
          const draft = await agents.redactar({
            ...input, ...scope, sources: state.research!.sources,
            ...(state.lesson && state.review ? { previousLesson: state.lesson, review: state.review } : {}),
          });
          await save({ lesson: draft, next: "review" });
        } catch (error) {
          if (!(error instanceof LessonEvidenceError)) throw error;
          // Citas inválidas: las detecta la app, no el Revisor. Cuentan como una corrección.
          await log("system", "review", `Hay citas sin respaldo válido en ${lesson}`);
          await reject({ lesson: error.lesson, review: appRejection(error.corrections, null) });
        }
        break;
      }
      case "review": {
        await log("reviewer", "review", `Comprobando ${lesson} con sus fuentes`);
        const draft = state.lesson!;
        const review = await agents.revisar({ ...input, ...scope, lesson: draft, sources: state.research!.sources });
        if (review.approved) {
          await save({ review, next: "publish" });
        } else {
          await log("reviewer", "review", `El Revisor encontró observaciones en ${lesson}`);
          await reject({ lesson: draft, review });
        }
        break;
      }
      case "publish": {
        const published = await units.publish(unitId, {
          lesson: state.lesson!, sources: state.research!.sources, review: state.review!,
          merge: merged && { absorbedUnitId: merged.id, ...combine(unit, merged) },
        });
        if (published) {
          await log("system", "save", merged
            ? `Lección ${unit.position} lista, combinada con la siguiente`
            : `Lección ${unit.position} lista`);
        }
        onProgress();
        return advanceCourse(unit.courseId, deps);
      }
      case "close":
        return failUnit(unit,
          `No se pudo aprobar la lección «${unit.title}». ${rejectionReason(state.review)}. Objetivo sin cubrir: ${unit.objective}`,
          deps);
    }
  }
}

type Topic = Pick<WorkflowUnit, "title" | "objective">;

/** La primera búsqueda es del objetivo; las demás, del concepto que quedó sin respaldo. */
function researchInput(input: LessonInput, { phase, round, review }: LessonState, merged: Topic | null) {
  if (phase === "merge" && merged && round === 0) {
    return { ...input, title: merged.title, objective: merged.objective,
      missingEvidence: `Respaldar ${merged.objective} junto con ${input.objective}` };
  }
  if (!review) return input;
  const missingEvidence = review.missingEvidence ?? input.objective;
  return { ...input, missingEvidence };
}

/** Título y objetivo de la lección combinada, con los textos del índice original. */
function combine(first: Topic, second: Topic): Topic {
  const lowered = /^\p{Lu}\p{Ll}/u.test(second.objective)
    ? second.objective[0]!.toLocaleLowerCase("es") + second.objective.slice(1)
    : second.objective;
  return {
    title: `${first.title} · ${second.title}`,
    objective: `${first.objective.trim().replace(/\.$/, "")} y ${lowered}`,
  };
}

function countSources(count: number, adjective = "encontrada"): string {
  return count === 1 ? `1 fuente ${adjective}` : `${count} fuentes ${adjective}s`;
}
