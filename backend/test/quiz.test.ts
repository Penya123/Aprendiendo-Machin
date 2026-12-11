import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apiErrorSchema,
  createQuizAttemptResponseSchema,
  type UnitStatus,
} from "@deskathon/contracts";
import {
  answerKeyFixture,
  attemptFailedFixture,
  attemptRequestFixture,
  unitReadyFixture,
} from "@deskathon/contracts/fixtures";
import type { QuizUnit } from "../src/db/repositories/attempts";
import { gradeAttempt } from "../src/evaluation/grade";
import { createApp } from "../src/http/app";
import type { Job } from "../src/workflows/queue";

const PATH = `/api/units/${unitReadyFixture.id}/quiz-attempts`;
const PRACTICE = attemptFailedFixture.reinforcements[0]!;

function setup({ status = "ready" as UnitStatus, toGenerate = [PRACTICE.id], enqueue = async (_: Job) => "run" } = {}) {
  const calls = { saved: 0, requested: [] as unknown[], jobs: [] as Job[], failed: [] as string[], events: [] as string[] };
  const unit: QuizUnit = {
    id: unitReadyFixture.id,
    courseId: unitReadyFixture.courseId,
    position: 1,
    status,
    questions: unitReadyFixture.questions.map(({ id, objective, options }) => ({
      id,
      objective,
      optionIds: options.map((option) => option.id),
    })),
  };
  const app = createApp({
    verifyToken: async (token) => token,
    corsOrigins: [],
    courses: { create: async () => "", setRunId: async () => {}, getForUser: async () => null, fail: async () => {} },
    units: { getForUser: async () => null },
    attempts: {
      findQuiz: async (id, userId) => (id === unit.id && userId === "user-1" ? unit : null),
      loadAnswerKey: async (questions) =>
        answerKeyFixture.filter((entry) => questions.some((question) => question.id === entry.questionId)),
      save: async (_user, _unit, results) => {
        calls.saved += 1;
        return new Map(results.map((result) => [result.questionId, `intento-${result.questionId}`]));
      },
    },
    reinforcements: {
      request: async (request) => {
        calls.requested.push(request);
        return { views: [PRACTICE], toGenerate };
      },
      fail: async (id) => void calls.failed.push(id),
    },
    events: { add: async (event) => void calls.events.push(event.message) },
    queue: { enqueue: async (job) => (calls.jobs.push(job), enqueue(job)) },
  });
  const submit = (body: unknown, user = "user-1", path = PATH) =>
    app.request(path, { method: "POST", headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify(body) });
  return { calls, submit };
}
const errorCode = async (response: Response) => apiErrorSchema.parse(await response.json()).error.code;

test("la calificación del fixture coincide con el contrato", () => {
  const { score, results } = attemptFailedFixture;
  assert.deepEqual(gradeAttempt(attemptRequestFixture.answers, answerKeyFixture), { score, results });
});

test("un intento con un error se guarda y encola su práctica", async () => {
  const { calls, submit } = setup();
  const response = await submit(attemptRequestFixture);
  assert.equal(response.status, 200);
  assert.deepEqual(createQuizAttemptResponseSchema.parse(await response.json()), attemptFailedFixture);
  assert.equal(calls.saved, 1);
  const failed = attemptFailedFixture.results.find((result) => !result.isCorrect)!;
  assert.deepEqual(calls.requested, [
    {
      userId: "user-1",
      courseId: unitReadyFixture.courseId,
      unitId: unitReadyFixture.id,
      failures: [{ objective: failed.failedObjective, attemptId: `intento-${failed.questionId}` }],
    },
  ]);
  assert.deepEqual(calls.jobs, [{ type: "reinforcement", reinforcementId: PRACTICE.id }]);
  assert.deepEqual(calls.events, ["Quiz de la lección 1 calificado: 2 de 3"]);
});

test("sin errores no se pide ninguna práctica, y se puede contestar solo una parte", async () => {
  const { calls, submit } = setup();
  const response = await submit({ answers: attemptRequestFixture.answers.slice(0, 1) });
  const body = createQuizAttemptResponseSchema.parse(await response.json());
  assert.deepEqual(body.score, { correct: 1, total: 1 });
  assert.deepEqual(body.reinforcements, []);
  assert.equal(calls.requested.length, 0);
});

test("una práctica que ya existe se devuelve sin volver a encolarla", async () => {
  const { calls, submit } = setup({ toGenerate: [] });
  const body = createQuizAttemptResponseSchema.parse(await (await submit(attemptRequestFixture)).json());
  assert.equal(body.reinforcements.length, 1);
  assert.equal(calls.jobs.length, 0);
});

test("si la cola falla, el alumno recibe su calificación y la práctica queda en failed", async (t) => {
  t.mock.method(console, "error", () => {});
  const { calls, submit } = setup({ enqueue: async () => Promise.reject(new Error("cola caída")) });
  const response = await submit(attemptRequestFixture);
  assert.equal(response.status, 200);
  const body = createQuizAttemptResponseSchema.parse(await response.json());
  assert.equal(body.reinforcements[0]!.status, "failed");
  assert.deepEqual(calls.failed, [PRACTICE.id]);
});

test("los intentos no válidos se rechazan sin guardar nada", async () => {
  const { calls, submit } = setup();
  const [first, second] = attemptRequestFixture.answers;
  for (const body of [
    null,
    { answers: [] },
    { answers: [first, first] },
    { answers: [{ questionId: first!.questionId, optionId: second!.optionId }] }, // opción de otra pregunta
    { answers: [{ questionId: unitReadyFixture.id, optionId: first!.optionId }] },
  ]) {
    const response = await submit(body);
    assert.equal(response.status, 400);
    assert.equal(await errorCode(response), "invalid_request");
  }
  for (const response of [
    await submit(attemptRequestFixture, "otro"),
    await submit(attemptRequestFixture, "user-1", "/api/units/abc/quiz-attempts"),
  ]) {
    assert.equal(response.status, 404);
  }
  const generating = setup({ status: "generating" });
  const notReady = await generating.submit(attemptRequestFixture);
  assert.equal(notReady.status, 409);
  assert.equal(await errorCode(notReady), "unit_not_ready");
  // Una lección que el Revisor no aprobó está oculta: su quiz tampoco se contesta.
  const rejected = setup({ status: "needs_review" });
  const hidden = await rejected.submit(attemptRequestFixture);
  assert.equal(hidden.status, 409);
  assert.equal(await errorCode(hidden), "unit_not_ready");
  assert.equal(calls.saved + generating.calls.saved + rejected.calls.saved, 0);
});
