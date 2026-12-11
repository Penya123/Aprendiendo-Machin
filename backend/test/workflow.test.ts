import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { CourseStatus, Review, UnitStatus } from "@deskathon/contracts";
import { createMockAgents } from "../src/agents/mock";
import type { Agents } from "../src/agents/types";
import { finalStatus } from "../src/db/repositories/courses";
import type { UnitContent } from "../src/db/repositories/units";
import type { WorkflowDeps } from "../src/workflows/generate-course";
import { processJob } from "../src/workflows/process-job";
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

test("genera las tres lecciones y cierra el curso", async (t) => {
  const { course, units, events } = await runCourse(t);
  assert.equal(course.status, "ready");
  assert.deepEqual(units.map((unit) => unit.status), ["ready", "ready", "ready"]);
  assert.deepEqual(units[0]!.content!.sources.map((source) => source.ref), ["S1", "S2"]);
  assert.equal(events.at(-1), "save: Curso completo");
});

test("si falta evidencia vuelve al Investigador y aprueba en la segunda ronda", async (t) => {
  let searches = 0;
  const { units } = await runCourse(t, (mock) => ({
    research: async (input) => {
      const found = await mock.research(input);
      if (input.missingEvidence === null) return found;
      searches += 1;
      assert.equal(input.missingEvidence, "Aritmética de punteros");
      // Una fuente repetida no recibe otro ref.
      return { ...found, results: [found.results[0]!, { title: "Nueva", url: "https://nueva.test", excerpts: [] }] };
    },
    review: async ({ sources }) =>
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

test("una cita a una fuente inexistente no se aprueba aunque el Revisor la acepte", async (t) => {
  let drafts = 0;
  const { course, units } = await runCourse(t, (mock) => ({
    draft: async (input) => {
      drafts += 1;
      const draft = await mock.draft(input);
      return input.unit.title === "Qué es un puntero"
        ? { ...draft, lessonMarkdown: "Dato sin respaldo [S9]" }
        : draft;
    },
  }));
  assert.equal(course.status, "partial");
  assert.deepEqual(units.map((unit) => unit.status), ["needs_review", "ready", "ready"]);
  assert.equal(drafts, 4); // una sola ronda de corrección
  assert.match(JSON.stringify(units[0]!.content!.review), /S9/);
});

test("un fallo pasajero se reintenta; uno permanente deja la unidad en failed", async (t) => {
  let failedOnce = false;
  const { course, units, events } = await runCourse(t, (mock) => ({
    draft: async (input) => {
      if (input.unit.title === "Punteros y funciones") throw new Error("modelo caído");
      if (input.unit.title === "Qué es un puntero" && !failedOnce) {
        failedOnce = true;
        throw new Error("modelo caído");
      }
      return mock.draft(input);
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
    plan: async (input) => ({ ...(await mock.plan(input)), units: [] }),
  }));
  assert.equal(course.status, "failed");
  assert.equal(units.length, 0);
});
