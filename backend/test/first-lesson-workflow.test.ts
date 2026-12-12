import assert from "node:assert/strict";
import test from "node:test";
import { demoPlan } from "@deskathon/contracts/fixtures";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { startServer, until } from "./helpers/course-workflow";
import { createMemoryStore } from "./helpers/memory-store";
import { planCourse } from "../src/workflows/generate-course";

for (const reuse of [true, false]) {
  test(`primera lección usa ${reuse ? 4 : 5} llamadas, revisión obligatoria y orden estricto`, async () => {
    const mock = createMockAgents({ delayMs: 0 });
    const research = await mock.investigarTemario({ topic: "Punteros en C" });
    const calls: string[] = [];
    let firstSavedAt = 0;
    const agents: Agents = { ...mock,
      investigarTemario: async () => { calls.push("outline-research"); return research; },
      planear: async input => {
        calls.push("plan");
        const plan = demoPlan(input.topic, input.level);
        return { ...plan, firstLessonEvidence: reuse ? {
          objective: plan.units[0]!.objective, coversObjective: true,
          fragments: [{ sourceRef: research.sources[0]!.ref, excerptIndex: 0 }],
        } : null };
      },
      investigar: async input => { calls.push(`research:${input.title}`); return mock.investigar(input); },
      redactar: async input => { calls.push(`draft:${input.title}`); return mock.redactar(input); },
      revisar: async input => {
        calls.push(`review:${input.title}`);
        return mock.revisar(input);
      },
    };
    const store = createMemoryStore([{ topic: "Punteros en C", level: "beginner" }]);
    startServer(store, agents, { override: ({ units }) => ({ units: { ...units, publish: async (id, content) => {
      const result = await units.publish(id, content);
      if (store.saved.length === 1) {
        firstSavedAt = calls.length;
        assert.equal(store.units[0]!.position, 1);
        assert.deepEqual(store.units.map(unit => unit.status), ["ready", "queued", "queued"]);
        if (reuse) assert.deepEqual(content.sources, [research.sources[0]]);
      }
      return result;
    } } }) });
    await until(() => store.finished);
    assert.equal(firstSavedAt, reuse ? 4 : 5);
    assert.equal(store.courses[0]!.status, "ready");
    const first = store.units[0]!;
    assert.equal(calls.filter(call => call === `review:${first.title}`).length, 1);
    assert.equal(calls.filter(call => call === `research:${first.title}`).length, reuse ? 0 : 1);
    assert.deepEqual(store.saved.map(saved => saved.unitId), store.units.map(unit => unit.id));
  });
}

test("un 429 al planear conserva la investigación inicial y solo repite el plan", async t => {
  t.mock.method(console, "error", () => {});
  const mock = createMockAgents({ delayMs: 0 });
  let searches = 0;
  let plans = 0;
  const store = createMemoryStore([{ topic: "Punteros en C", level: "beginner" }]);
  startServer(store, { ...mock,
    investigarTemario: async input => { searches += 1; return mock.investigarTemario(input); },
    planear: async input => {
      if (plans++ === 0) throw Object.assign(new Error("429"), { statusCode: 429 });
      return mock.planear(input);
    },
  }, { retryDelayMs: () => 0 });
  await until(() => store.finished);
  assert.equal(searches, 1);
  assert.equal(plans, 2);
  assert.equal(store.courses[0]!.status, "ready");
  assert.ok(store.units.every(unit => unit.round === 0));
});

test("un reinicio entre investigación y plan retoma la evidencia persistida", async () => {
  const mock = createMockAgents({ delayMs: 0 });
  const store = createMemoryStore([{ topic: "Punteros en C", level: "beginner" }]);
  const deps = { ...store.repositories, agents: { ...mock, planear: async () => { throw new Error("reinicio"); } },
    queue: { enqueue: async () => "job" } };
  await assert.rejects(planCourse(store.courses[0]!.id, deps), /reinicio/);
  assert.equal(store.units.length, 0);
  await planCourse(store.courses[0]!.id, { ...deps, agents: { ...mock,
    investigarTemario: async () => { throw new Error("No debe repetir la búsqueda guardada"); },
  } });
  assert.equal(store.units.length, 3);
});
