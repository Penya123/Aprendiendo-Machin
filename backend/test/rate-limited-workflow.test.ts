import assert from "node:assert/strict";
import { setImmediate as nextTurn } from "node:timers/promises";
import { test } from "node:test";
import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { demoPlan } from "@deskathon/contracts/fixtures";
import { agentSettings, rateLimitedModel } from "../src/agents/model";
import { ModelRequestLimiter } from "../src/agents/rate-limit";
import { mockModel } from "../src/agents/test/helpers";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { runConcurrentCourses } from "./helpers/course-workflow";

test("dos cursos en la cola comparten cuota, continúan tras un 429 y guardan cada lección", async t => {
  const mock = createMockAgents({ delayMs: 0 });
  // Preparar fixtures antes del reloj simulado: el mock usa timers/promises para su animación.
  const research = await mock.investigar({ topic: "A", title: "Fuentes", objective: "Aprender A" });
  const draft = await mock.redactar({ topic: "A", title: "Lección", objective: "Aprender A", sources: research.sources });
  const review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
  const starts: { topic: string; step: string; title?: string; at: number }[] = [];
  let active = 0;
  let maxActive = 0;
  let sent429 = false;
  const model = rateLimitedModel(new MockLanguageModelV4({ modelId: "openai/gpt-5-mini", doGenerate: async params => {
    const message = params.prompt.find(message => message.role === "user");
    assert.ok(message?.role === "user");
    const part = message.content.find(part => part.type === "text");
    assert.ok(part?.type === "text");
    starts.push({ ...JSON.parse(part.text), at: Date.now() });
    active += 1;
    maxActive = Math.max(maxActive, active);
    try {
      await nextTurn();
      if (!sent429 && JSON.parse(part.text).topic === "A") {
        sent429 = true;
        throw Object.assign(new Error("429 de prueba"), {
          statusCode: 429, isRetryable: true, responseHeaders: { "Retry-After": "3" },
        });
      }
      return mockModel([{ type: "text", text: "ok" }]).doGenerate({ prompt: [] });
    } finally { active -= 1; }
  } }), new ModelRequestLimiter());
  const stages: { topic: string; step: string; title?: string }[] = [];
  async function call(step: string, input: { topic: string; title?: string }) {
    const entry = { topic: input.topic, title: input.title, step };
    await generateText({ ...agentSettings({ model }), prompt: JSON.stringify(entry) });
    stages.push(entry);
  }
  const agents: Agents = {
    ...mock,
    investigarTemario: async input => { await call("outline-research", input); return research; },
    planear: async input => { await call("plan", input); return demoPlan(input.topic, input.level); },
    investigar: async input => { await call("research", input); return research; },
    redactar: async input => { await call("draft", input); return draft; },
    revisar: async input => { await call("review", input); return review; },
  };
  let finished = false;
  const run = runConcurrentCourses(agents, [{ topic: "A", level: "beginner" }, { topic: "B", level: "advanced" }]);
  void run.then(() => { finished = true; });
  async function flush() { for (let i = 0; i < 12; i += 1) await nextTurn(); }
  await flush();
  for (let i = 0; i < 15 && !finished; i += 1) {
    t.mock.timers.tick(i === 0 ? 3_000 : 60_000);
    await flush();
  }
  assert.equal(finished, true, "Los dos cursos deben terminar sin esperas reales");
  const { courses, units, jobs, events, saved } = await run;
  assert.deepEqual(courses.map(course => course.status), ["ready", "ready"]);
  assert.equal(units.length, 6);
  assert.equal(jobs.filter(job => job.type === "unit").length, 6);
  assert.equal(saved.length, 6);
  assert.ok(saved[0]!.stillPending > 0, "La primera lección se guarda antes de terminar los cursos");
  assert.equal(events.filter(event => event.step === "retry").length, 0, "El 429 no reinicia el trabajo completo");
  assert.ok(maxActive >= 2, "Las llamadas independientes de otros cursos pueden solaparse");
  assert.equal(starts.length, stages.length + 1, "El reintento cuenta como otra petición");
  for (const start of starts) assert.ok(starts.filter(other => other.at > start.at - 60_000 && other.at <= start.at).length <= 5);
  for (const topic of ["A", "B"]) {
    const steps = stages.filter(stage => stage.topic === topic);
    assert.deepEqual(steps.slice(0, 2).map(stage => stage.step), ["outline-research", "plan"]);
    for (const unit of units.filter(unit => unit.course.topic === topic)) {
      assert.deepEqual(steps.filter(step => step.title === unit.title).map(step => step.step), ["research", "draft", "review"]);
      assert.equal(unit.status, "ready");
    }
  }
});

test("al agotar los reintentos del modelo y del trabajo, el workflow cierra el curso como failed", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
  t.mock.method(console, "error", () => {});
  let attempts = 0;
  const model = rateLimitedModel(new MockLanguageModelV4({ doGenerate: async () => {
    attempts += 1;
    throw Object.assign(new Error("429 persistente de prueba"), { statusCode: 429, isRetryable: true });
  } }), new ModelRequestLimiter());
  const agents: Agents = {
    ...createMockAgents({ delayMs: 0 }),
    investigarTemario: async () => {
      await generateText({ ...agentSettings({ model }), prompt: "prueba" });
      throw new Error("La petición debía fallar");
    },
  };
  let finished = false;
  const run = runConcurrentCourses(agents, [{ topic: "Error persistente", level: "beginner" }]);
  void run.then(() => { finished = true; });
  for (let i = 0; i < 12 && !finished; i += 1) {
    for (let j = 0; j < 12; j += 1) await nextTurn();
    t.mock.timers.tick(60_000);
  }
  for (let j = 0; j < 12; j += 1) await nextTurn();
  assert.equal(finished, true);
  const { courses, units, jobs, events } = await run;
  assert.equal(attempts, 8, "Cuatro intentos por llamada y dos entregas del trabajo");
  assert.equal(jobs.length, 2);
  assert.equal(courses[0]!.status, "failed");
  assert.equal(units.length, 0);
  assert.equal(events.filter(event => event.step === "retry").length, 1);
  assert.equal(events.filter(event => event.step === "error").length, 1);
});
