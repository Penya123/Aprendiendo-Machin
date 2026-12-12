import { randomUUID } from "node:crypto";
import { z } from "zod";

/** Mensajes de la cola. Un mensaje por plan, uno por unidad y uno por práctica de refuerzo. */
export const jobSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("plan"), courseId: z.uuid() }),
  z.object({ type: z.literal("unit"), unitId: z.uuid() }),
  z.object({ type: z.literal("reinforcement"), reinforcementId: z.uuid() }),
]);
export type Job = z.infer<typeof jobSchema>;

export interface JobQueue {
  /** Devuelve el id del trabajo. */
  enqueue(job: Job): Promise<string>;
}

/** Si lanza un error, la cola vuelve a entregar el trabajo hasta agotar los intentos. */
export type JobHandler = (job: Job, delivery: { lastAttempt: boolean }) => Promise<void>;

export const MAX_ATTEMPTS = 2;

/** Cola en memoria para desarrollo. En AWS la reemplaza SQS con la misma interfaz. */
export function createLocalQueue(handler: JobHandler, { concurrency = 3, idPrefix = "local-" } = {}): JobQueue {
  const pending: { job: Job; attempt: number; key: string }[] = [];
  const activeIds = new Map<string, string>();
  let running = 0;

  function drain() {
    while (running < concurrency && pending.length > 0) {
      const next = pending.shift()!;
      running += 1;
      void deliver(next).finally(() => {
        running -= 1;
        drain();
      });
    }
  }

  async function deliver({ job, attempt, key }: { job: Job; attempt: number; key: string }) {
    const lastAttempt = attempt >= MAX_ATTEMPTS;
    let retry = false;
    try {
      await handler(job, { lastAttempt });
    } catch (error) {
      // Solo el stack: los errores del AI SDK arrastran el prompt y la respuesta completos.
      console.error("Trabajo fallido", job, error instanceof Error ? error.stack : error);
      if (!lastAttempt) {
        pending.push({ job, attempt: attempt + 1, key });
        retry = true;
      }
    } finally {
      if (!retry) activeIds.delete(key);
    }
  }

  return {
    async enqueue(job) {
      // Reanudar un plan no debe lanzar dos generaciones de la misma unidad a la vez.
      const key = job.type === "plan" ? `plan:${job.courseId}`
        : job.type === "unit" ? `unit:${job.unitId}` : `reinforcement:${job.reinforcementId}`;
      const existing = activeIds.get(key);
      if (existing) return existing;
      const id = `${idPrefix}${randomUUID()}`;
      activeIds.set(key, id);
      pending.push({ job, attempt: 1, key });
      setImmediate(drain);
      return id;
    },
  };
}
