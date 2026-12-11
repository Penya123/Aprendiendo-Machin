import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { CourseStatus, Review, UnitStatus } from "@deskathon/contracts";
import { CoursePlanError, LessonEvidenceError } from "../src/agents";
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
async function runCourse(t: TestContext, overrides: (mock: Agents) => Partial<Agents> = () => ({})) {
  t.mock.method(console, "error", () => {});
  const mock = createMockAgents({ delayMs: 0 });
  const course = { id: "c1", topic: "Punteros en C", level: "beginner" as const, lessonCount: 3, status: "queued" as CourseStatus };
  const units: FakeUnit[] = [];
  const events: string[] = [];
  const pending = (status: string) => status === "queued" || status === "generating";
  const find = (id: string) => units.find((unit) => unit.id === id)!;
  let closed!: () => void;
  const done = new Promise<void>((resolve) => (closed = resolve));

  const queue = createLocalQueue((job, delivery) => processJob(job, delivery, deps));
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
  return { course, units, events };
}

const rejected = (extra: Partial<Review> = {}): Review => ({
  approved: false,
  needsMoreEvidence: false,
  missingEvidence: null,
  corrections: [{ target: "lesson", issue: "Falta precisión", suggestion: "Precisar" }],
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
        [{ target: "citations", issue: "El marcador [S9] no tiene fuente", suggestion: "Quitarlo" }],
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

test("si el plan falla o no trae las lecciones pedidas, el curso queda en failed", async (t) => {
  const { course, units } = await runCourse(t, (mock) => ({
    planear: async (input) => ({ ...(await mock.planear(input)), units: [] }),
  }));
  assert.equal(course.status, "failed");
  assert.equal(units.length, 0);
});

test("el workflow reintenta CoursePlanError y cierra sin guardar un plan incompleto", async (t) => {
  let calls = 0;
  const { course, units, events } = await runCourse(t, () => ({
    planear: async ({ lessonCount }) => {
      calls += 1;
      throw new CoursePlanError(lessonCount, lessonCount - 1);
    },
  }));
  assert.equal(calls, 2);
  assert.equal(course.status, "failed");
  assert.equal(units.length, 0);
  assert.ok(events.includes("retry: Reintentando el plan del curso"));
});
