import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { forgetCourse, rememberCourse, restoreCourse } from "../src/lib/recent-courses";

const KEY = "aprendiendo:recent-courses";
let storage: Map<string, string>;
const ids = () => (JSON.parse(storage.get(KEY) ?? "[]") as { id: string }[]).map((course) => course.id);

beforeEach(() => {
  storage = new Map([["aprendiendo:demo:v2", "cursos del demo"]]);
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } } });
  for (const id of ["c", "b", "a"]) rememberCourse({ id, topic: `Tema ${id}` });
});

test("quitar un curso solo lo saca de la lista y deshacer lo devuelve a su lugar", () => {
  const forgotten = forgetCourse("b");
  assert.deepEqual(ids(), ["a", "c"]);
  assert.equal(storage.get("aprendiendo:demo:v2"), "cursos del demo");
  restoreCourse(forgotten!);
  assert.deepEqual(ids(), ["a", "b", "c"]);
  assert.equal(forgetCourse("no existe"), null);
});

test("un curso quitado vuelve a la lista si se abre de nuevo", () => {
  forgetCourse("c");
  rememberCourse({ id: "c", topic: "Tema c" });
  assert.deepEqual(ids(), ["c", "a", "b"]);
});
