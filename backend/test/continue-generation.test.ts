import assert from "node:assert/strict";
import { test } from "node:test";
import type { Plan, Review } from "@deskathon/contracts";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { generateUnit } from "../src/workflows/generate-course";
import { startServer, until } from "./helpers/course-workflow";
import { createMemoryStore } from "./helpers/memory-store";

const plan: Plan = { title: "Seis habilidades", summary: "Fixture sintético", units: Array.from({ length: 6 }, (_, i) => ({
  title: `Habilidad ${String.fromCharCode(65 + i)}`, objective: `Demostrar la habilidad ${String.fromCharCode(65 + i)}.`,
})) };
const rejection: Review = { approved: false, needsMoreEvidence: false, missingEvidence: null,
  corrections: [{ target: "lesson", excerpt: null, issue: "No enseña la habilidad esencial", suggestion: "Conservar la habilidad" }] };
const setup = () => {
  const store = createMemoryStore([{ topic: "Habilidades", level: "beginner" }]);
  store.addPlan(store.courses[0]!.id, plan);
  return { store, mock: createMockAgents({ delayMs: 0 }) };
};

for (const mergeApproved of [false, true]) test(`seis lecciones: fusión ${mergeApproved ? "aprobada" : "rechazada"} entrega cinco aprobadas`, async () => {
  const { store, mock } = setup();
  const original = store.units.map(unit => unit.id);
  let reviews = 0;
  let merges = 0;
  const order: string[] = [];
  const server = startServer(store, { ...mock,
    redactar: async input => {
      const current = store.units.find(unit => unit.title === input.title)!;
      assert.ok(store.units.every(unit => unit.position >= current.position || ["ready", "failed"].includes(unit.status)));
      if (input.title === plan.units[1]!.title && input.mergeWith) merges += 1;
      if (!mergeApproved && input.title === plan.units[2]!.title) {
        assert.equal(store.units[1]!.status, "failed");
        assert.ok(input.uncoveredObjectives?.includes(plan.units[1]!.objective));
      }
      order.push(input.title);
      return mock.redactar(input);
    },
    revisar: async input => {
      if (input.title !== plan.units[1]!.title) return mock.revisar(input);
      reviews += 1;
      return input.mergeWith && mergeApproved ? mock.revisar(input) : rejection;
    },
  }, { retryDelayMs: () => 0 });
  await until(() => store.finished);
  server.stop();
  assert.equal(reviews, 3);
  assert.equal(merges, 1);
  assert.equal(store.units.filter(unit => unit.status === "ready").length, 5);
  assert.equal(store.courses[0]!.planObjectives.length, 6, "Estimación original estable");
  assert.equal(store.courses[0]!.status, mergeApproved ? "ready" : "partial");
  assert.equal(store.courses[0]!.lessonCount, mergeApproved ? 5 : 6);
  if (!mergeApproved) {
    assert.equal(store.units[1]!.status, "failed");
    assert.match(store.units[1]!.error!, /No enseña la habilidad esencial/);
    assert.deepEqual(store.units.map(unit => unit.id), original, "La candidata a fusión mantiene lugar e ID");
    assert.ok(order.includes(plan.units[2]!.title));
  } else {
    assert.deepEqual(store.units[1]!.objectives, [plan.units[1]!.objective, plan.units[2]!.objective]);
    assert.ok(!order.includes(plan.units[2]!.title), "La absorbida no se ejecuta aparte");
  }
});

test("reinicio entre guardar el fallo y encolar la siguiente retoma la tercera sin repetir finales", async t => {
  t.mock.method(console, "error", () => {});
  const { store, mock } = setup();
  const secondId = store.units[1]!.id;
  const calls: string[] = [];
  const agents: Agents = { ...mock,
    redactar: async input => { calls.push(input.title); return mock.redactar(input); },
    revisar: async input => input.title === plan.units[1]!.title ? rejection : mock.revisar(input),
  };
  let stopped = false;
  const first = startServer(store, agents, { retryDelayMs: () => 0, override: ({ units }) => ({ units: {
    ...units, fail: async (id, reason) => {
      const result = await units.fail(id, reason);
      if (id === secondId) { stopped = true; first.stop(); return new Promise<never>(() => {}); }
      return result;
    },
  } }) });
  await until(() => stopped || store.finished);
  assert.ok(stopped);
  assert.deepEqual(store.units.map(unit => unit.status), ["ready", "failed", "queued", "queued", "queued", "queued"]);
  assert.equal(store.courses[0]!.status, "generating");
  const previousCalls = [...calls];
  const reason = store.units[1]!.error;
  const second = startServer(store, agents, { retryDelayMs: () => 0 });
  await until(() => store.finished);
  second.stop();
  assert.equal(store.courses[0]!.status, "partial");
  assert.equal(store.units.filter(unit => unit.status === "ready").length, 5);
  assert.deepEqual(calls.slice(previousCalls.length), plan.units.slice(2).map(unit => unit.title));
  assert.equal(store.units[1]!.error, reason);

  // Una entrega vieja de la unidad fallida no modifica el curso ya cerrado.
  const snapshot = structuredClone(store.courses);
  await generateUnit(secondId, { ...store.repositories, agents, queue: { enqueue: async () => { throw new Error("Curso cerrado"); } } });
  assert.deepEqual(store.courses, snapshot);
});

test("un trabajo posterior espera al primer pendiente; ready y failed permiten avanzar", async () => {
  const { store, mock } = setup();
  store.units[0]!.status = "ready";
  store.units[1]!.status = "failed";
  store.units[2]!.status = "generating";
  const enqueued: string[] = [];
  await generateUnit(store.units[5]!.id, { ...store.repositories, agents: { ...mock,
    investigar: async () => { throw new Error("No ejecutar unidad posterior"); },
  }, queue: { enqueue: async job => { if (job.type === "unit") enqueued.push(job.unitId); return "job"; } } });
  assert.deepEqual(enqueued, [store.units[2]!.id]);
  assert.equal(store.units[5]!.status, "queued");
});

test("un prerrequisito sin respaldo puede fallar también, sin bloquear habilidades independientes", async () => {
  const { store, mock } = setup();
  let targeted = 0;
  const server = startServer(store, { ...mock,
    investigar: async input => {
      if (input.title === plan.units[2]!.title && input.missingEvidence) {
        targeted += 1;
        assert.ok(input.uncoveredObjectives?.includes(plan.units[1]!.objective));
      }
      return mock.investigar(input);
    },
    revisar: async input => {
      if (input.title === plan.units[1]!.title) return rejection;
      if (input.title === plan.units[2]!.title) {
        assert.ok(input.uncoveredObjectives?.includes(plan.units[1]!.objective));
        return { ...rejection, needsMoreEvidence: true, missingEvidence: "Prerrequisito esencial de B para C" };
      }
      return mock.revisar(input);
    },
  }, { retryDelayMs: () => 0 });
  await until(() => store.finished);
  server.stop();
  assert.ok(targeted > 0);
  assert.deepEqual(store.units.map(unit => unit.status), ["ready", "failed", "failed", "ready", "ready", "ready"]);
  assert.match(store.units[2]!.error!, /Prerrequisito esencial/);
});
