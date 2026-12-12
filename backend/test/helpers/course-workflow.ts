import { randomUUID } from "node:crypto";
import type { CourseLevel, Plan } from "@deskathon/contracts";
import { finalStatus, type WorkflowCourse } from "../../src/db/repositories/courses";
import type { NewEvent } from "../../src/db/repositories/events";
import type { UnitContent, WorkflowUnit } from "../../src/db/repositories/units";
import type { Agents } from "../../src/workflows/agents";
import { processJob, type WorkflowDeps } from "../../src/workflows/process-job";
import { createLocalQueue, type Job } from "../../src/workflows/queue";

/** Repositorios de prueba: ejecuta la cola y el workflow reales sin escribir en Supabase. */
export async function runConcurrentCourses(agents: Agents, inputs: { topic: string; level: CourseLevel }[],
  onEvent: (event: NewEvent) => Promise<void> = async () => {}) {
  const courses: (WorkflowCourse & { plan?: Plan; finishedAt?: number })[] = inputs.map(input => ({
    ...input, id: randomUUID(), lessonCount: null, status: "queued",
  }));
  const units: (WorkflowUnit & { round: number; content?: UnitContent; savedAt?: number })[] = [];
  const events: NewEvent[] = [];
  const jobs: Job[] = [];
  const saved: { courseId: string; unitId: string; at: number; stillPending: number }[] = [];
  let closed!: () => void;
  const done = new Promise<void>(resolve => { closed = resolve; });
  const findCourse = (id: string) => courses.find(course => course.id === id)!;
  const findUnit = (id: string) => units.find(unit => unit.id === id)!;
  const pending = (status: string) => status === "queued" || status === "generating";
  function checkDone() {
    if (courses.every(course => !pending(course.status))) setImmediate(closed);
  }
  const queue = createLocalQueue((job, delivery) => {
    jobs.push(job);
    return processJob(job, delivery, deps);
  });
  const deps: WorkflowDeps = {
    agents, queue,
    courses: {
      findForWorkflow: async id => ({ ...findCourse(id) }),
      markGenerating: async id => { findCourse(id).status = "generating"; },
      savePlan: async (id, plan) => {
        if (units.some(unit => unit.courseId === id)) return;
        const course = findCourse(id);
        course.plan = plan;
        course.lessonCount = plan.units.length;
        units.push(...plan.units.map((unit, i) => ({ ...unit, id: randomUUID(), courseId: id,
          position: i + 1, status: "queued" as const, round: 0,
          course: { topic: course.topic, level: course.level } })));
      },
      fail: async id => {
        const course = findCourse(id);
        course.status = "failed";
        course.finishedAt = Date.now();
        for (const unit of units.filter(unit => unit.courseId === id && pending(unit.status))) unit.status = "failed";
        checkDone();
      },
      settle: async id => {
        const course = findCourse(id);
        const status = finalStatus(units.filter(unit => unit.courseId === id).map(unit => unit.status));
        if (!status || !pending(course.status)) return null;
        course.status = status;
        course.finishedAt = Date.now();
        checkDone();
        return status;
      },
    },
    units: {
      findForWorkflow: async id => ({ ...findUnit(id) }),
      listByCourse: async id => units.filter(unit => unit.courseId === id).map(unit => ({ ...unit })),
      markGenerating: async id => { findUnit(id).status = "generating"; },
      setRevisionRound: async (id, round) => { findUnit(id).round = round; },
      saveContent: async (id, content) => {
        const unit = findUnit(id);
        Object.assign(unit, { status: content.status, content, savedAt: Date.now() });
        saved.push({ courseId: unit.courseId, unitId: id, at: Date.now(),
          stillPending: units.filter(unit => pending(unit.status)).length });
      },
      fail: async id => { findUnit(id).status = "failed"; },
    },
    events: { add: async event => { events.push(event); await onEvent(event); } },
    reinforcements: {
      findForWorkflow: async () => null, markGenerating: async () => {},
      saveContent: async () => {}, fail: async () => {},
    },
  };
  await Promise.all(courses.map(course => queue.enqueue({ type: "plan", courseId: course.id })));
  await done;
  return { courses, units, events, jobs, saved };
}
