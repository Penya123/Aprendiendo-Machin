import { randomUUID } from "node:crypto";
import type { CourseLevel, Plan, UnitStatus } from "@deskathon/contracts";
import { finalStatus, type WorkflowCourse } from "../../src/db/repositories/courses";
import type { NewEvent } from "../../src/db/repositories/events";
import type { UnitContent, WorkflowUnit } from "../../src/db/repositories/units";
import type { LessonResearch } from "../../src/agents";
import { initialState } from "../../src/workflows/lesson-state";
import type { WorkflowDeps } from "../../src/workflows/process-job";

export interface MemoryCourse extends WorkflowCourse {
  error: string | null;
  planObjectives: string[];
  finishedAt?: number;
}
export interface MemoryUnit extends WorkflowUnit {
  objectives: string[];
  error: string | null;
  round: number;
  content?: UnitContent;
}

const pending = (status: string) => status === "queued" || status === "generating";

/**
 * Base de datos en memoria con las reglas de las funciones SQL (supabase/test/ las comprueba en
 * PostgreSQL). Sobrevive a la cola, así que permite simular un reinicio del servidor.
 */
export function createMemoryStore(inputs: { topic: string; level: CourseLevel }[]) {
  const courses: MemoryCourse[] = inputs.map((input) => ({
    ...input, id: randomUUID(), lessonCount: null, status: "queued", error: null, planObjectives: [],
  }));
  let units: MemoryUnit[] = [];
  const research = new Map<string, LessonResearch>();
  const drafts = new Map<string, unknown>();
  const events: NewEvent[] = [];
  const saved: { courseId: string; unitId: string; at: number; stillPending: number }[] = [];
  const findCourse = (id: string) => courses.find((course) => course.id === id)!;
  const ofCourse = (id: string) =>
    units.filter((unit) => unit.courseId === id).sort((a, b) => a.position - b.position);
  function finish(course: MemoryCourse, status: MemoryCourse["status"], error: string | null) {
    Object.assign(course, { status, error, finishedAt: Date.now() });
  }
  function addPlan(courseId: string, plan: Plan, statuses: UnitStatus[] = []) {
    const course = findCourse(courseId);
    course.lessonCount = plan.units.length;
    course.planObjectives = plan.units.map((unit) => unit.objective);
    units.push(...plan.units.map((unit, i) => ({
      ...unit, id: randomUUID(), courseId, position: i + 1, status: statuses[i] ?? ("queued" as const),
      objectives: [unit.objective], error: null, round: 0, course: { topic: course.topic, level: course.level },
    })));
  }

  const repositories: Omit<WorkflowDeps, "agents" | "queue"> = {
    courses: {
      findForWorkflow: async (id) => ({ ...findCourse(id) }),
      markGenerating: async (id) => { if (pending(findCourse(id).status)) findCourse(id).status = "generating"; },
      loadResearch: async id => structuredClone(research.get(id) ?? null),
      saveResearch: async (id, found) => { research.set(id, structuredClone(found)); },
      savePlan: async (id, plan, firstResearch) => {
        if (ofCourse(id).length > 0) return;
        addPlan(id, plan);
        if (firstResearch) drafts.set(ofCourse(id)[0]!.id,
          structuredClone({ ...initialState, research: firstResearch, next: "draft" }));
        research.delete(id);
      },
      fail: async (id, message) => finish(findCourse(id), "failed", message),
      settle: async (id) => {
        const course = findCourse(id);
        const status = finalStatus(ofCourse(id), course.planObjectives);
        if (!status || !pending(course.status)) return null;
        finish(course, status, status === "ready" ? null : ofCourse(id).filter(unit => unit.status === "failed").map(unit => unit.error).filter(Boolean).join("\n"));
        return status;
      },
    },
    units: {
      findForWorkflow: async (id) => {
        const unit = units.find((unit) => unit.id === id);
        return unit ? { ...unit } : null;
      },
      listByCourse: async (id) => ofCourse(id).map((unit) => ({ ...unit })),
      markGenerating: async (id) => {
        const unit = units.find((unit) => unit.id === id)!;
        if (unit.status !== "ready" && unit.status !== "failed") unit.status = "generating";
      },
      loadDraft: async (id) => structuredClone(drafts.get(id) ?? null),
      saveDraft: async (id, state, round) => {
        // Como jsonb: solo sobrevive lo que se puede serializar.
        drafts.set(id, JSON.parse(JSON.stringify(state)));
        units.find((unit) => unit.id === id)!.round = round;
      },
      fail: async (id, reason) => {
        const unit = units.find(unit => unit.id === id)!;
        if (!unit || !pending(findCourse(unit.courseId).status) || ["ready", "failed"].includes(unit.status)) return false;
        if (ofCourse(unit.courseId).some(other => other.position < unit.position && !["ready", "failed"].includes(other.status))) {
          throw new Error("Hay una lección anterior pendiente");
        }
        Object.assign(unit, { status: "failed", error: reason });
        return true;
      },
      publish: async (id, content) => {
        const unit = units.find((unit) => unit.id === id)!;
        const course = findCourse(unit.courseId);
        if (unit.status === "ready" || unit.status === "failed" || !pending(course.status)) return false;
        if (!content.review.approved) throw new Error("Solo se publican lecciones aprobadas");
        if (ofCourse(course.id).some((other) => other.position < unit.position && !["ready", "failed"].includes(other.status))) {
          throw new Error("Hay una lección anterior sin aprobar");
        }
        if (content.merge) {
          const { absorbedUnitId, ...combined } = content.merge;
          const absorbed = units.find((unit) => unit.id === absorbedUnitId);
          if (absorbed?.position !== unit.position + 1 || absorbed.status !== "queued") throw new Error("Fusión inválida");
          units = units.filter((unit) => unit !== absorbed);
          for (const other of ofCourse(course.id)) if (other.position > absorbed.position) other.position -= 1;
          Object.assign(unit, combined, { objectives: [...unit.objectives, ...absorbed.objectives] });
          course.lessonCount = ofCourse(course.id).length;
        }
        Object.assign(unit, { status: "ready", content: structuredClone(content) });
        drafts.delete(id);
        saved.push({ courseId: course.id, unitId: id, at: Date.now(),
          stillPending: units.filter((unit) => pending(unit.status)).length });
        return true;
      },
    },
    events: { add: async (event) => void events.push(event) },
    reinforcements: {
      findForWorkflow: async () => null, markGenerating: async () => {},
      saveContent: async () => {}, fail: async () => {},
    },
  };
  return { courses, drafts, events, saved, addPlan, repositories,
    get units() { return courses.flatMap((course) => ofCourse(course.id)); },
    get finished() { return courses.every((course) => !pending(course.status)); } };
}
export type MemoryStore = ReturnType<typeof createMemoryStore>;
