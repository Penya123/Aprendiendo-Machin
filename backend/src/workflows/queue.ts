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
  const pending: { job: Job; attempt: number }[] = [];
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

  async function deliver({ job, attempt }: { job: Job; attempt: number }) {
    const lastAttempt = attempt >= MAX_ATTEMPTS;
    try {
      await handler(job, { lastAttempt });
    } catch (error) {
      // Solo el stack: los errores del AI SDK arrastran el prompt y la respuesta completos.
      console.error("Trabajo fallido", job, error instanceof Error ? error.stack : error);
      if (!lastAttempt) pending.push({ job, attempt: attempt + 1 });
    }
  }

  return {
    async enqueue(job) {
      pending.push({ job, attempt: 1 });
      setImmediate(drain);
      return `${idPrefix}${randomUUID()}`;
    },
  };
}
