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
});
