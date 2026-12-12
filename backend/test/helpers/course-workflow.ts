import type { CourseLevel } from "@deskathon/contracts";
import type { NewEvent } from "../../src/db/repositories/events";
import type { Agents } from "../../src/workflows/agents";
import { processJob, type WorkflowDeps } from "../../src/workflows/process-job";
import { createLocalQueue, type Job } from "../../src/workflows/queue";
import { createMemoryStore, type MemoryStore } from "./memory-store";

type DepsOverride = (deps: WorkflowDeps) => Partial<WorkflowDeps>;

/**
 * Arranca la cola y el workflow reales sobre un almacén y encola sus cursos, como hace el servidor al
 * iniciar. Llamarlo otra vez con el mismo almacén equivale a reiniciar el proceso; stop() lo «mata»:
 * nada de lo que siga en marcha puede volver a escribir.
 */
export function startServer(store: MemoryStore, agents: Agents, { retryDelayMs, override = () => ({}) }: {
  retryDelayMs?: (attempt: number) => number; override?: DepsOverride } = {}) {
  const jobs: Job[] = [];
  let stopped = false;
  const never = new Promise<never>(() => {});
  const alive = <T extends object>(target: T): T => new Proxy(target, {
    get: (object, key, receiver) => {
      const value: unknown = Reflect.get(object, key, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => (stopped ? never : (value as (...a: unknown[]) => unknown).apply(object, args));
    },
  });
  const queue = createLocalQueue((job, delivery) => {
    if (stopped) return never;
    jobs.push(job);
    return processJob(job, delivery, deps);
  }, retryDelayMs && { retryDelayMs });
  const base: WorkflowDeps = { agents, queue, ...store.repositories };
  const merged = { ...base, ...override(base) };
  const deps: WorkflowDeps = {
    agents: alive(merged.agents), queue: alive(merged.queue), courses: alive(merged.courses),
    units: alive(merged.units), events: alive(merged.events), reinforcements: alive(merged.reinforcements),
  };
  for (const course of store.courses) void queue.enqueue({ type: "plan", courseId: course.id });
  return { jobs, stop: () => { stopped = true; } };
}

export async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await new Promise<void>((resolve) => setImmediate(resolve));
}

/** Ejecuta cursos completos con la cola y el workflow reales sin escribir en Supabase. */
export async function runConcurrentCourses(agents: Agents, inputs: { topic: string; level: CourseLevel }[],
  onEvent: (event: NewEvent) => Promise<void> = async () => {}) {
  const store = createMemoryStore(inputs);
  let closed!: () => void;
  const done = new Promise<void>((resolve) => { closed = resolve; });
  const { jobs } = startServer(store, agents, { override: ({ events, courses }) => {
    const closing = <A extends unknown[], R>(write: (...args: A) => Promise<R>) => async (...args: A) => {
      const result = await write(...args);
      if (store.finished) setImmediate(closed);
      return result;
    };
    return {
      events: { add: async (event) => { await events.add(event); await onEvent(event); } },
      courses: { ...courses, fail: closing(courses.fail), close: closing(courses.close), settle: closing(courses.settle) },
    };
  } });
  await done;
  return { courses: store.courses, units: store.units, events: store.events, jobs, saved: store.saved };
}
