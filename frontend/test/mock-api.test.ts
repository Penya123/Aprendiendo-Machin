import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { mockApi } from "../src/lib/mock-api";
import type { CourseLevel } from "../src/lib/contracts";

const key = "aprendiendo:demo:v2";
let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    localStorage: { getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value) },
  } });
});

test("el modo demo guarda el nivel y utiliza Principiante si se omite", async () => {
  for (const level of [undefined, "intermediate", "advanced"] as const) {
    const { courseId } = await mockApi.createCourse("Probabilidad condicional", level);
    const course = await mockApi.getCourse(courseId);
    assert.equal(course.level, level ?? "beginner");
    assert.equal(JSON.parse(storage.get(key)!)[courseId].level, level ?? "beginner");
  }
  await assert.rejects(mockApi.createCourse("Probabilidad", "experto" as CourseLevel));
});

test("conserva un curso demo anterior con sus IDs, intento y práctica guardados", async () => {
  const unitId = "old-u1";
  const result = { questionId: `${unitId}-q1`, selectedOptionId: `${unitId}-q1-o1`,
    correctOptionId: `${unitId}-q1-o2`, isCorrect: false, explanation: "Explicación anterior",
    failedObjective: "Usar *" };
  const state = { old: { id: "old", topic: "Punteros en C", createdAt: Date.now() - 120000,
    answers: { [unitId]: { [result.questionId]: result } },
    reinforcements: [{ id: "old-reinforcement", unitId, objective: "Usar *", createdAt: Date.now() - 60000 }] } };
  storage.set(key, JSON.stringify(state));
  const course = await mockApi.getCourse("old");
  assert.equal(course.level, "beginner");
  assert.equal(course.units.length, 3);
  assert.equal(course.units[0].id, unitId);
  const unit = await mockApi.getUnit(unitId);
  assert.deepEqual(unit.latestResult?.results, [result]);
  assert.equal(unit.reinforcements[0].id, "old-reinforcement");
  assert.equal(unit.reinforcements[0].status, "ready");
  assert.deepEqual(JSON.parse(storage.get(key)!), state);
  // Este tema ahora produce una unidad nueva; un curso anterior debe conservar sus tres.
  const legacyGeneric = { id: "general", topic: "Operador de dirección en C",
    createdAt: Date.now() - 120000, answers: {}, reinforcements: [] };
  storage.set(key, JSON.stringify({ ...state, general: legacyGeneric }));
  assert.equal((await mockApi.getCourse("general")).units.length, 3);
  await mockApi.createCourse("Probabilidad y estadística", "advanced");
  assert.deepEqual(JSON.parse(storage.get(key)!).old, state.old);
  assert.deepEqual(JSON.parse(storage.get(key)!).general, legacyGeneric);
});

test("guarda índices adaptativos y mantiene el total y el quiz al recargar", async () => {
  for (const [topic, level, count] of [["Operador de dirección en C", "beginner", 1],
    ["Probabilidad y estadística", "intermediate", 6]] as const) {
    const { courseId } = await mockApi.createCourse(topic, level);
    const pending = await mockApi.getCourse(courseId);
    assert.equal(pending.lessonCount, null);
    assert.equal(pending.units.length, 0);
    const saved = JSON.parse(storage.get(key)!);
    assert.equal(saved[courseId].outline.units.length, count);
    saved[courseId].createdAt -= 120000;
    storage.set(key, JSON.stringify(saved));
    const ready = await mockApi.getCourse(courseId);
    assert.equal(ready.lessonCount, count);
    assert.equal(ready.units.length, count);
    assert.equal(ready.level, level);
    assert.equal(ready.title, saved[courseId].outline.title);
    assert.equal(ready.summary, saved[courseId].outline.summary);
    assert.deepEqual(ready.units.map(u => u.objective), saved[courseId].outline.units.map((u: { objective: string }) => u.objective));
    const unitId = ready.units[0].id;
    const question = (await mockApi.getUnit(unitId)).questions[0];
    const result = await mockApi.submitQuizAttempt(unitId, { answers: [{ questionId: question.id, optionId: question.options[1].id }] });
    assert.equal(result.reinforcements.length, 1);
    const reloaded = await mockApi.getUnit(unitId);
    assert.deepEqual(reloaded.latestResult, { score: result.score, results: result.results });
    assert.equal(reloaded.reinforcements[0].id, result.reinforcements[0].id);
    assert.equal((await mockApi.getCourse(courseId)).units.length, count);
  }
});

test("el modo demo cambia los objetivos al elegir otro nivel", async () => {
  const goals: string[] = [];
  for (const level of ["beginner", "intermediate", "advanced"] as const) {
    const { courseId } = await mockApi.createCourse("Probabilidad y estadística", level);
    const saved = JSON.parse(storage.get(key)!);
    goals.push(saved[courseId].outline.units[0].objective);
  }
  assert.equal(new Set(goals).size, 3);
});
