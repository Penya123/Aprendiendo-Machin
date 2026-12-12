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

export interface Delivery {
  /** Leerlo al fallar, no al empezar: avanzar devuelve los intentos. */
  readonly lastAttempt: boolean;
  /** El trabajo guardó un paso: los fallos siguientes se cuentan desde cero. */
  progress?(): void;
}

/** Si lanza un error, la cola vuelve a entregar el trabajo hasta agotar los intentos. */
export type JobHandler = (job: Job, delivery: Delivery) => Promise<void>;

/**
 * Entregas sin avanzar antes de dar el trabajo por fallido. Una lección retoma el paso pendiente,
 * así que admite más: con las esperas de abajo aguanta unos 8 minutos de AI Gateway sin cupo.
 */
export const MAX_ATTEMPTS: Record<Job["type"], number> = { plan: 2, unit: 5, reinforcement: 2 };

/** 30 s, 1 min, 2 min y 4 min. La espera no ocupa un lugar de la cola. */
const defaultRetryDelay = (attempt: number) => Math.min(30_000 * 2 ** (attempt - 1), 240_000);

/** Cola en memoria usada en local y en el proceso único de EC2 (src/local.ts). */
export function createLocalQueue(handler: JobHandler, { concurrency = 3, idPrefix = "local-",
  retryDelayMs = defaultRetryDelay } = {}): JobQueue {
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

  async function deliver(entry: { job: Job; attempt: number; key: string }) {
    const { job, key } = entry;
    const isLast = () => entry.attempt >= MAX_ATTEMPTS[job.type];
    let retry = false;
    try {
      await handler(job, {
        get lastAttempt() { return isLast(); },
        progress: () => { entry.attempt = 1; },
      });
    } catch (error) {
      // Solo el stack: los errores del AI SDK arrastran el prompt y la respuesta completos.
      console.error("Trabajo fallido", job, error instanceof Error ? error.stack : error);
      if (!isLast()) {
        const { attempt } = entry;
        retry = true;
        setTimeout(() => {
          pending.push({ job, attempt: attempt + 1, key });
          drain();
        }, retryDelayMs(attempt));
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
