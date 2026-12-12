import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { gateway } from "ai";
import { AGENT_MODEL, rateLimitedModel, type AgentOptions } from "../model";
import { ModelRequestLimiter } from "../rate-limit";
import { createRealAgents, type Agents } from "../../workflows/agents";
import { runConcurrentCourses } from "../../../test/helpers/course-workflow";

const outputPath = process.argv[2] ?? "/tmp/deskathon-agents/concurrent-courses.json";
const context = new AsyncLocalStorage<{ topic: string; step: string }>();
const attempts: { topic?: string; step?: string; model: string; startedAt: number; finishedAt?: number;
  statusCode?: number; errorName?: string }[] = [];

async function main() {
  const agents = createRealAgents(); // Exige la clave del servidor, sin imprimirla.
  const startedAt = Date.now();
  const abortSignal = AbortSignal.timeout(20 * 60_000);
  await mkdir(dirname(outputPath), { recursive: true });
  const limiter = new class extends ModelRequestLimiter {
    override run<T>(modelId: string, send: (startedAt: number) => Promise<T>, signal?: AbortSignal): Promise<T> {
      return super.run(modelId, async sentAt => {
        const attempt = { ...context.getStore(), model: modelId, startedAt: sentAt } as typeof attempts[number];
        attempts.push(attempt);
        console.log(JSON.stringify({ event: "attempt", ...attempt, elapsedMs: attempt.startedAt - startedAt }));
        try {
          return await send(sentAt);
        } catch (error) {
          const failure = error as { statusCode?: number; name?: string };
          attempt.statusCode = failure?.statusCode;
          attempt.errorName = failure?.name;
          throw error;
        } finally {
          attempt.finishedAt = Date.now();
          await checkpoint();
        }
      }, signal);
    }
  }();
  // Registrar la marca exacta de admisión, antes de los awaits internos del AI SDK.
  const model = rateLimitedModel(gateway(AGENT_MODEL), limiter);
  function tracked<I extends { topic: string }, O>(step: string, agent: (input: I, options?: AgentOptions) => Promise<O>) {
    return (input: I) => context.run({ topic: input.topic, step }, () => agent(input, { model, abortSignal }));
  }
  const trackedAgents: Agents = {
    ...agents,
    investigarTemario: tracked("outline-research", agents.investigarTemario),
    planear: tracked("plan", agents.planear),
    investigar: tracked("research", agents.investigar),
    redactar: tracked("draft", agents.redactar),
    revisar: tracked("review", agents.revisar),
  };
  // Escribir secuencialmente para que dos respuestas concurrentes no mezclen el JSON.
  let writing = Promise.resolve();
  function checkpoint(extra: object = {}) {
    const data = JSON.stringify({ model: AGENT_MODEL, startedAt, timestampSource: "limiter-admission", attempts, ...extra }, null, 2);
    writing = writing.then(() => writeFile(outputPath, data, { mode: 0o600 }));
    return writing;
  }
  const result = await runConcurrentCourses(trackedAgents, [
    { topic: process.argv[3] ?? "Qué elemento químico representa H en la tabla periódica", level: "beginner" },
    { topic: process.argv[4] ?? "Qué elemento químico representa O en la tabla periódica", level: "beginner" },
  ], async event => {
    console.log(JSON.stringify({ event: "workflow", ...event, elapsedMs: Date.now() - startedAt }));
  });
  const finishedAt = Date.now();
  const summary = result.courses.map(course => ({ topic: course.topic, status: course.status,
    units: course.lessonCount, durationMs: course.finishedAt! - startedAt }));
  const maxPerWindow = Math.max(0, ...attempts.map(attempt => attempts.filter(other => other.model === attempt.model
    && other.startedAt > attempt.startedAt - 60_000 && other.startedAt <= attempt.startedAt).length));
  await checkpoint({ finishedAt, summary, result, maxPerWindow });
  assert.ok(maxPerWindow <= 5, "Se excedieron cinco intentos en una ventana móvil");
  assert.ok(result.units.length > 0);
  assert.ok(result.units.every(unit => unit.status === "ready" || unit.status === "needs_review"), "Alguna lección falló técnicamente");
  assert.ok(result.courses.every(course => course.status === "ready" || course.status === "partial"));
  console.log(JSON.stringify({ summary, attempts: attempts.length, maxPerWindow, rateLimits: attempts.filter(attempt => attempt.statusCode === 429).length,
    durationMs: finishedAt - startedAt, artifactPath: outputPath }));
}

main().catch((error: unknown) => {
  // No imprimir mensajes o cuerpos del proveedor que pudieran contener datos sensibles.
  const statusCode = (error as { statusCode?: unknown } | null)?.statusCode;
  console.error("Falló la validación concurrente:", {
    name: error instanceof Error ? error.name : "UnknownError",
    statusCode: typeof statusCode === "number" ? statusCode : undefined,
  });
  process.exitCode = 1;
});
