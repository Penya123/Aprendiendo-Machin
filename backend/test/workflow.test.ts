import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { CourseLevel, CourseStatus, Plan, Review, UnitStatus } from "@deskathon/contracts";
import { LessonEvidenceError } from "../src/agents";
import { finalStatus } from "../src/db/repositories/courses";
import type { UnitContent } from "../src/db/repositories/units";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { processJob, type WorkflowDeps } from "../src/workflows/process-job";
import { createLocalQueue } from "../src/workflows/queue";

interface FakeUnit {
  id: string;
  position: number;
  title: string;
  objective: string;
  status: UnitStatus;
  round: number;
  content?: UnitContent;
}

/** Ejecuta un curso completo con la cola local y una base de datos en memoria. */
async function runCourse(t: TestContext, overrides: (mock: Agents) => Partial<Agents> = () => ({}),
  config: { topic?: string; level?: CourseLevel; existingPlan?: Plan } = {}) {
  t.mock.method(console, "error", () => {});
  const mock = createMockAgents({ delayMs: 0 });
  const course = { id: "c1", topic: config.topic ?? "Punteros en C", level: config.level ?? "beginner", lessonCount: null as number | null, status: "queued" as CourseStatus };
  const units: FakeUnit[] = (config.existingPlan?.units ?? []).map((unit, i) => ({
    ...unit, id: `old-u${i + 1}`, position: i + 1, status: "queued", round: 0,
  }));
  const jobs: import("../src/workflows/queue").Job[] = [];
  const events: string[] = [];
  const pending = (status: string) => status === "queued" || status === "generating";
  const find = (id: string) => units.find((unit) => unit.id === id)!;
  let closed!: () => void;
  const done = new Promise<void>((resolve) => (closed = resolve));

  const queue = createLocalQueue((job, delivery) => { jobs.push(job); return processJob(job, delivery, deps); });
  const deps: WorkflowDeps = {
    agents: { ...mock, ...overrides(mock) },
    queue,
    reinforcements: {
      findForWorkflow: async () => null,
      markGenerating: async () => {},
      saveContent: async () => {},
      fail: async () => {},
    },
    events: { add: async (event) => void events.push(`${event.step}: ${event.message}`) },
    courses: {
      findForWorkflow: async () => ({ ...course }),
      markGenerating: async () => void (course.status = "generating"),
      savePlan: async (_id, plan) => {
        if (units.length) return;
        course.lessonCount = plan.units.length;
        plan.units.forEach((unit, index) =>
          units.push({ ...unit, id: `u${index + 1}`, position: index + 1, status: "queued", round: 0 }),
        );
      },
      fail: async () => {
        course.status = "failed";
        closed();
      },
      settle: async () => {
        const status = finalStatus(units.map((unit) => unit.status));
        if (!status || !pending(course.status)) return null;
        course.status = status;
        setImmediate(closed);
        return status;
      },
    },
    units: {
      findForWorkflow: async (id) => ({ ...find(id), courseId: course.id, course }),
      listByCourse: async () => units.map((unit) => ({ ...unit })),
      markGenerating: async (id) => void (find(id).status = "generating"),
      setRevisionRound: async (id, round) => void (find(id).round = round),
      saveContent: async (id, content) => void Object.assign(find(id), { status: content.status, content }),
      fail: async (id) => void (find(id).status = "failed"),
    },
  };
  await queue.enqueue({ type: "plan", courseId: course.id });
  await done;
  return { course, units, events, jobs };
}

const rejected = (extra: Partial<Review> = {}): Review => ({
  approved: false,
  needsMoreEvidence: false,
  missingEvidence: null,
  corrections: [{ target: "lesson", excerpt: null, issue: "Falta precisión", suggestion: "Precisar" }],
  ...extra,
});

test("genera las lecciones de una en una y en orden", async (t) => {
  let active = 0;
  let maxActive = 0;
  const order: string[] = [];
  await runCourse(t, (mock) => ({
    investigar: async (input) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      order.push(input.title);
      try {
        return await mock.investigar(input);
      } finally {
        active -= 1;
      }
    },
    redactar: async (input) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return await mock.redactar(input);
      } finally {
        active -= 1;
      }
    },
  }));
  assert.equal(maxActive, 1);
  assert.equal(order.length, 3);
});

test("una lección que falla del todo no detiene las siguientes", async (t) => {
  const { units } = await runCourse(t, (mock) => ({
    redactar: async (input) => {
      if (input.title === "Qué es un puntero") throw new Error("modelo caído");
      return mock.redactar(input);
    },
  }));
  assert.deepEqual(units.map((unit) => unit.status), ["failed", "ready", "ready"]);
});

test("genera las tres lecciones y cierra el curso", async (t) => {
  const { course, units, events } = await runCourse(t);
  assert.equal(course.status, "ready");
  assert.deepEqual(units.map((unit) => unit.status), ["ready", "ready", "ready"]);
  assert.deepEqual(units[0]!.content!.sources.map((source) => source.ref), ["S1", "S2"]);
  assert.equal(events.at(-1), "save: Curso completo");
});

test("si falta evidencia vuelve al Investigador y conserva las fuentes anteriores", async (t) => {
  let searches = 0;
  const { units } = await runCourse(t, (mock) => ({
    investigar: async (input) => {
      const found = await mock.investigar(input);
      if (!input.missingEvidence) return found;
      searches += 1;
      assert.equal(input.missingEvidence, "Aritmética de punteros");
      const [repeated, other] = found.sources;
      return { searchIds: ["otra"], sources: [repeated!, { ...other!, url: "https://nueva.test" }] };
    },
    revisar: async ({ sources }) =>
      sources.length === 2
        ? rejected({ needsMoreEvidence: true, missingEvidence: "Aritmética de punteros" })
        : { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] },
  }));
  assert.equal(searches, 3);
  for (const unit of units) {
    assert.equal(unit.status, "ready");
    assert.equal(unit.round, 1);
    assert.deepEqual(unit.content!.sources.map((source) => source.ref), ["S1", "S2", "S3"]);
  }
});

test("si la búsqueda adicional falla, la corrección sigue con las fuentes que había", async (t) => {
  const { units, events } = await runCourse(t, (mock) => ({
    investigar: async (input) => {
      if (input.missingEvidence) throw new Error("sin resultados");
      return mock.investigar(input);
    },
    revisar: async () => rejected({ needsMoreEvidence: true, missingEvidence: "Más detalle" }),
  }));
  assert.deepEqual(units.map((unit) => unit.status), ["needs_review", "needs_review", "needs_review"]);
  assert.equal(units[0]!.content!.sources.length, 2);
  assert.ok(events.includes("research: No se encontró más evidencia para la lección 1"));
});

test("las citas inválidas se corrigen dos veces y, si persisten, queda en needs_review", async (t) => {
  let calls = 0;
  const { course, units } = await runCourse(t, (mock) => ({
    redactar: async (input) => {
      const draft = await mock.redactar(input);
      if (input.title !== "Qué es un puntero") return draft;
      calls += 1;
      if (calls > 1) assert.match(JSON.stringify(input.review), /S9/);
      throw new LessonEvidenceError(
        [{ target: "citations", excerpt: null, issue: "El marcador [S9] no tiene fuente", suggestion: "Quitarlo" }],
        draft,
      );
    },
  }));
  assert.equal(calls, 3);
  assert.equal(course.status, "partial");
  assert.deepEqual(units.map((unit) => unit.status), ["needs_review", "ready", "ready"]);
  assert.match(JSON.stringify(units[0]!.content!.review), /S9/);
});

test("un fallo pasajero se reintenta; uno permanente deja la unidad en failed", async (t) => {
  let failedOnce = false;
  const { course, units, events } = await runCourse(t, (mock) => ({
    redactar: async (input) => {
      if (input.title === "Punteros y funciones") throw new Error("modelo caído");
      if (input.title === "Qué es un puntero" && !failedOnce) {
        failedOnce = true;
        throw new Error("modelo caído");
      }
      return mock.redactar(input);
    },
  }));
  assert.equal(course.status, "partial");
  assert.deepEqual(units.map((unit) => unit.status), ["ready", "ready", "failed"]);
  assert.ok(events.includes("retry: Reintentando la lección 1"));
  assert.ok(events.includes("error: No se pudo generar la lección 3"));
  assert.ok(events.every((event) => !event.includes("modelo caído")));
});

test("si el plan devuelve un índice vacío, el curso queda en failed", async (t) => {
  const { course, units } = await runCourse(t, (mock) => ({
    planear: async (input) => ({ ...(await mock.planear(input)), units: [] }),
  }));
  assert.equal(course.status, "failed");
  assert.equal(units.length, 0);
});

test("si falla la investigación inicial, reintenta y cierra sin inventar un plan", async (t) => {
  let calls = 0;
  const { course, units, events } = await runCourse(t, () => ({
    investigarTemario: async () => { calls += 1; throw new Error("sin evidencia"); },
    planear: async () => { throw new Error("No debe planear sin evidencia"); },
  }));
  assert.equal(calls, 2);
  assert.equal(course.status, "failed");
  assert.equal(units.length, 0);
  assert.ok(events.includes("retry: Reintentando el plan del curso"));
});

for (const [topic, level, count] of [["Operador de dirección en C", "beginner", 1],
  ["Probabilidad y estadística", "intermediate", 6]] as const) {
  test(`investiga antes del índice y encola exactamente ${count} unidades para ${topic}`, async (t) => {
    let researched = false;
    let lessonCalls = 0;
    const { course, units, jobs } = await runCourse(t, mock => ({
      investigarTemario: async input => {
        assert.deepEqual(input, { topic, level });
        researched = true;
        return mock.investigarTemario(input);
      },
      planear: async input => {
        assert.ok(researched);
        assert.equal(input.level, level);
        assert.ok(input.sources[0]!.excerpts.length > 0);
        assert.equal("lessonCount" in input, false);
        return { title: topic, summary: "Índice investigado", units: Array.from({ length: count }, (_, i) => ({
          title: `Concepto ${i + 1}`, objective: `Aplicar el concepto ${i + 1} de ${topic}.`,
        })) };
      },
      investigar: async input => { assert.equal(input.level, level); lessonCalls += 1; return mock.investigar(input); },
      redactar: async input => { assert.equal(input.level, level); return mock.redactar(input); },
      revisar: async input => { assert.equal(input.level, level); return mock.revisar(input); },
    }), { topic, level });
    assert.equal(course.status, "ready");
    assert.equal(course.lessonCount, count);
    assert.equal(lessonCalls, count);
    assert.deepEqual(jobs.filter(job => job.type === "unit").map(job => job.unitId), units.map(unit => unit.id));
  });
}

test("retoma un índice existente sin volver a investigar ni planear ni cambiar IDs", async (t) => {
  const existingPlan = { title: "Índice anterior", summary: "Conservar", units: [
    { title: "Lección anterior", objective: "Aplicar una regla previa." },
  ] };
  const { course, units, jobs } = await runCourse(t, () => ({
    investigarTemario: async () => { throw new Error("No debe volver a investigar"); },
    planear: async () => { throw new Error("No debe reemplazar un índice guardado"); },
  }), { existingPlan });
  assert.equal(course.status, "ready");
  assert.equal(units[0]!.id, "old-u1");
  assert.equal(units[0]!.title, existingPlan.units[0]!.title);
  assert.equal(jobs.filter(job => job.type === "unit").length, 1);
});

test("reencolar un trabajo pendiente o en curso conserva su ID y no duplica generaciones", async () => {
  let calls = 0;
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const running = new Promise<void>(resolve => { started = resolve; });
  const queue = createLocalQueue(async () => { calls += 1; started(); await gate; });
  const job = { type: "unit" as const, unitId: "u1" };
  const firstId = await queue.enqueue(job);
  assert.equal(await queue.enqueue(job), firstId);
  await running;
  assert.equal(await queue.enqueue(job), firstId);
  release();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.notEqual(await queue.enqueue(job), firstId);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
});
