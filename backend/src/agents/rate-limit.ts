import { AsyncResource } from "node:async_hooks";

/** Cuota compartida por modelo dentro de un proceso Node; no coordina otras réplicas. */
const REQUESTS_PER_WINDOW = 5;
const WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_RETRIES = 3;
const MAX_TRANSIENT_RETRIES = 1;
const BACKOFF_MS = 2_000;

interface WaitingAttempt {
  notBefore: number;
  start: () => void;
}

interface ModelQueue {
  starts: number[];
  waiting: WaitingAttempt[];
  blockedUntil: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** Gateway envuelve APICallError en cause; las cabeceras están en ese error interno. */
function failureDetails(error: unknown) {
  let rateLimited = false;
  let retryable = false;
  let retryAfter: string | undefined;
  const seen = new Set<unknown>();
  while (typeof error === "object" && error !== null && !seen.has(error)) {
    seen.add(error);
    const failure = error as { statusCode?: number; isRetryable?: boolean;
      responseHeaders?: Record<string, string>; cause?: unknown };
    rateLimited ||= failure.statusCode === 429;
    retryable ||= failure.isRetryable === true;
    if (failure.responseHeaders) {
      retryAfter ??= Object.entries(failure.responseHeaders)
        .find(([key]) => key.toLowerCase() === "retry-after")?.[1];
    }
    error = failure.cause;
  }
  return { rateLimited, retryable, retryAfter };
}

function retryAfterMs(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const text = value.trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    const ms = Number(text) * 1000;
    return Number.isFinite(ms) ? ms : undefined;
  }
  // HTTP-date, no valores numéricos inválidos que Date.parse interpretaría como años.
  if (!/[a-z]/i.test(text)) return undefined;
  const deadline = Date.parse(text);
  return Number.isFinite(deadline) ? Math.max(0, deadline - Date.now()) : undefined;
}

export class ModelRequestLimiter {
  private readonly models = new Map<string, ModelQueue>();

  /** Cada reintento entra al final de la misma FIFO y consume un nuevo cupo al empezar. */
  async run<T>(modelId: string, attempt: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    let notBefore = 0;
    for (let retry = 0; ; retry += 1) {
      signal?.throwIfAborted();
      try {
        return await this.enqueue(modelId, async () => {
          try {
            return await attempt();
          } catch (error) {
            const { rateLimited, retryAfter } = failureDetails(error);
            if (rateLimited) {
              // Incluso el último 429 pausa las llamadas de los demás cursos.
              this.pause(modelId, retryAfterMs(retryAfter) ?? BACKOFF_MS * 2 ** retry);
            }
            throw error;
          }
        }, notBefore, signal);
      } catch (error) {
        signal?.throwIfAborted();
        const { rateLimited, retryable } = failureDetails(error);
        const maxRetries = rateLimited ? MAX_RATE_LIMIT_RETRIES : MAX_TRANSIENT_RETRIES;
        if ((!rateLimited && !retryable) || retry >= maxRetries) throw error;
        // El 429 ya pausó todo el modelo. Otros fallos transitorios solo esperan su backoff.
        notBefore = rateLimited ? 0 : Date.now() + BACKOFF_MS * 2 ** retry;
      }
    }
  }

  private state(modelId: string): ModelQueue {
    let state = this.models.get(modelId);
    if (!state) {
      state = { starts: [], waiting: [], blockedUntil: 0 };
      this.models.set(modelId, state);
    }
    return state;
  }

  private pause(modelId: string, delayMs: number) {
    const state = this.state(modelId);
    state.blockedUntil = Math.max(state.blockedUntil, Date.now() + delayMs);
    this.drain(state);
  }

  private enqueue<T>(modelId: string, attempt: () => Promise<T>, notBefore: number, signal?: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const state = this.state(modelId);
      const onAbort = () => {
        const index = state.waiting.indexOf(entry);
        if (index === -1) return;
        state.waiting.splice(index, 1);
        signal?.removeEventListener("abort", onAbort);
        reject(signal?.reason);
        this.drain(state);
      };
      // El timer puede pertenecer a otro curso; preservar su contexto de logs/telemetría.
      const entry: WaitingAttempt = { notBefore, start: AsyncResource.bind(() => {
        signal?.removeEventListener("abort", onAbort);
        // Invocar ahora: el registro coincide con el inicio real, sin esperar otros resultados.
        try { void attempt().then(resolve, reject); } catch (error) { reject(error); }
      }, "AIModelAttempt") };
      signal?.addEventListener("abort", onAbort, { once: true });
      state.waiting.push(entry);
      this.drain(state);
    });
  }

  private drain(state: ModelQueue) {
    if (state.timer !== undefined) {
      clearTimeout(state.timer);
      state.timer = undefined;
    }
    const now = Date.now();
    state.starts = state.starts.filter(start => start > now - WINDOW_MS);
    while (state.waiting.length > 0 && state.starts.length < REQUESTS_PER_WINDOW
      && now >= state.blockedUntil && now >= state.waiting[0]!.notBefore) {
      const next = state.waiting.shift()!;
      state.starts.push(Date.now());
      next.start();
    }
    if (state.waiting.length === 0) return;
    const nextSlot = state.starts.length >= REQUESTS_PER_WINDOW ? state.starts[0]! + WINDOW_MS : now;
    const readyAt = Math.max(nextSlot, state.blockedUntil, state.waiting[0]!.notBefore);
    // Node limita los timers a un entero de 32 bits; no adelantar Retry-After muy largos.
    state.timer = setTimeout(() => this.drain(state), Math.min(2_147_483_647, Math.max(0, readyAt - now)));
  }
}

/** Un solo limitador para todos los agentes y cursos de este proceso. */
export const gatewayRequestLimiter = new ModelRequestLimiter();
