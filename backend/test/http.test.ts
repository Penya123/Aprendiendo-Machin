import assert from "node:assert/strict";
import { test } from "node:test";
import { apiErrorSchema } from "@deskathon/contracts";
import { unitReadyFixture } from "@deskathon/contracts/fixtures";
import { createApp, type AppDeps } from "../src/http/app";
import type { Job } from "../src/workflows/queue";

const COURSE_ID = unitReadyFixture.courseId;

function setup(overrides: Partial<AppDeps> = {}) {
  const calls = { created: [] as Parameters<AppDeps["courses"]["create"]>[], failed: [] as string[], jobs: [] as Job[] };
  const app = createApp({
    verifyToken: async (token) => (token === "valido" ? "user-1" : null),
    corsOrigins: ["https://app.test"],
    courses: {
      create: async (...args) => (calls.created.push(args), COURSE_ID),
      setRunId: async () => {},
      getForUser: async () => null,
      fail: async (id) => void calls.failed.push(id),
    },
    units: { getForUser: async (id) => (id === unitReadyFixture.id ? unitReadyFixture : null) },
    // Las rutas del quiz se prueban en quiz.test.ts.
    attempts: { findQuiz: async () => null, loadAnswerKey: async () => [], save: async () => new Map() },
    reinforcements: { request: async () => ({ views: [], toGenerate: [] }), fail: async () => {} },
    events: { add: async () => {} },
    queue: { enqueue: async (job) => (calls.jobs.push(job), "run-1") },
    ...overrides,
  });
  const request = (path: string, init: RequestInit = {}, token = "valido") =>
    app.request(path, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });
  return { app, calls, request };
}
const post = (body: string): RequestInit => ({ method: "POST", body });
const errorCode = async (response: Response) => apiErrorSchema.parse(await response.json()).error.code;

test("crear un curso responde 202 y encola su plan", async () => {
  const { calls, request } = setup();
  const response = await request("/api/courses", post('{"topic":"  Punteros en C "}'));
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { courseId: COURSE_ID });
  assert.deepEqual(calls.created, [["user-1", "Punteros en C", "beginner"]]);
  assert.deepEqual(calls.jobs, [{ type: "plan", courseId: COURSE_ID }]);
});

test("acepta y transmite los tres niveles; rechaza valores inválidos antes de crear un curso", async () => {
  const { calls, request } = setup();
  for (const level of ["beginner", "intermediate", "advanced"]) {
    assert.equal((await request("/api/courses", post(JSON.stringify({ topic: "Probabilidad", level })))).status, 202);
    assert.equal(calls.created.at(-1)![2], level);
  }
  for (const level of ["experto", "", null, 2]) {
    assert.equal((await request("/api/courses", post(JSON.stringify({ topic: "Probabilidad", level })))).status, 400);
  }
  assert.equal(calls.created.length, 3);
  assert.equal(calls.jobs.length, 3);
});

test("sin sesión válida responde 401", async () => {
  const { app, request, calls } = setup();
  for (const response of [
    await app.request("/api/courses", post('{"topic":"Punteros"}')),
    await request("/api/courses", post('{"topic":"Punteros"}'), "otro"),
    await request(`/api/units/${unitReadyFixture.id}`, {}, "otro"),
  ]) {
    assert.equal(response.status, 401);
    assert.equal(await errorCode(response), "unauthorized");
  }
  assert.equal(calls.created.length, 0);
});

test("un cuerpo inválido responde 400", async () => {
  const { request } = setup();
  for (const body of ["", "no es json", "{}", '{"topic":" "}', "null"]) {
    const response = await request("/api/courses", post(body));
    assert.equal(response.status, 400);
    assert.equal(await errorCode(response), "invalid_request");
  }
});

test("un recurso ajeno, inexistente o con id inválido responde 404", async () => {
  const { request } = setup();
  for (const path of [`/api/courses/${COURSE_ID}`, "/api/courses/abc", "/api/units/abc", "/api/nada"]) {
    const response = await request(path);
    assert.equal(response.status, 404);
    assert.equal(await errorCode(response), "not_found");
  }
});

test("si la cola falla, el curso se cierra y el detalle no llega al alumno", async (t) => {
  t.mock.method(console, "error", () => {});
  const { request, calls } = setup({
    queue: {
      enqueue: async () => {
        throw new Error("detalle interno");
      },
    },
  });
  const response = await request("/api/courses", post('{"topic":"Punteros"}'));
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /detalle interno/);
  assert.deepEqual(calls.failed, [COURSE_ID]);
});

test("CORS acepta solo los orígenes configurados, sin pedir sesión en el preflight", async () => {
  const { app } = setup();
  const preflight = (origin: string) =>
    app.request("/api/courses", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
  const allowed = await preflight("https://app.test");
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "https://app.test");
  assert.equal((await preflight("https://otro.test")).headers.get("Access-Control-Allow-Origin"), null);
});
