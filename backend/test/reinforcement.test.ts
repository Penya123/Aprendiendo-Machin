import assert from "node:assert/strict";
import { test } from "node:test";
import type { Review, UnitStatus } from "@deskathon/contracts";
import { attemptFailedFixture, unitReadyFixture } from "@deskathon/contracts/fixtures";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { generateReinforcement } from "../src/workflows/generate-reinforcement";
import { processJob, type WorkflowDeps } from "../src/workflows/process-job";
import type { Job } from "../src/workflows/queue";

const PRACTICE = attemptFailedFixture.reinforcements[0]!;

const approved: Review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
const rejected: Review = {
  ...approved,
  approved: false,
  corrections: [{ target: "exercise", excerpt: null, issue: "La solución no compila", suggestion: "Corregirla" }],
};

/** Una práctica en cola y sus agentes, con la base de datos en memoria. */
function practice(overrides: Partial<Agents> = {}, unitStatus: UnitStatus = "ready") {
  const state: { status: UnitStatus; title?: string; review?: Review } = { status: "queued" };
  const events: string[] = [];
  const deps = {
    agents: { ...createMockAgents({ delayMs: 0 }), ...overrides },
    events: { add: async (event) => void events.push(`${event.step}: ${event.message}`) },
    reinforcements: {
      findForWorkflow: async (id) => ({
        id,
        courseId: unitReadyFixture.courseId,
        unitId: unitReadyFixture.id,
        objective: PRACTICE.objective,
        status: state.status,
        selectedOption: "*x",
        unit: {
          position: 1,
          status: unitStatus,
          lessonMarkdown: unitReadyFixture.lessonMarkdown!,
          exampleMarkdown: unitReadyFixture.exampleMarkdown!,
          exercise: unitReadyFixture.exercise!,
          sources: unitReadyFixture.sources,
        },
      }),
      markGenerating: async () => void (state.status = "generating"),
      saveContent: async (_id, { status, reinforcement, review }) =>
        void Object.assign(state, { status, title: reinforcement.title, review }),
      fail: async () => void (state.status = "failed"),
    },
  } as Pick<WorkflowDeps, "agents" | "events" | "reinforcements"> as WorkflowDeps;
  return { state, events, deps };
}

test("genera la práctica con el error del alumno y la deja lista", async () => {
  const mock = createMockAgents({ delayMs: 0 });
  const { state, events, deps } = practice({
    reforzar: async (input) => {
      assert.equal(input.selectedOption, "*x");
      assert.equal(input.failedObjective, PRACTICE.objective);
      assert.deepEqual(input.sources, unitReadyFixture.sources);
      return mock.reforzar(input);
    },
  });
  await generateReinforcement(PRACTICE.id, deps);
  assert.equal(state.status, "ready");
  assert.equal(events.at(-1), "save: Práctica de refuerzo lista");

  // Una entrega repetida no la vuelve a generar.
  const total = events.length;
  await generateReinforcement(PRACTICE.id, deps);
  assert.equal(events.length, total);
});

test("una práctica rechazada se corrige una vez; si persiste, queda en needs_review", async () => {
  const mock = createMockAgents({ delayMs: 0 });
  for (const [secondReview, expected] of [[approved, "ready"], [rejected, "needs_review"]] as const) {
    let corrections = 0;
    const { state, deps } = practice({
      reforzar: async (input) => ({ ...(await mock.reforzar(input)), review: rejected }),
      corregirRefuerzo: async (input) => {
        corrections += 1;
        assert.deepEqual(input.review, rejected);
        assert.ok(input.previousReinforcement.title);
        return { reinforcement: { ...input.previousReinforcement, title: "Corregida" }, review: secondReview };
      },
    });
    await generateReinforcement(PRACTICE.id, deps);
    assert.equal(corrections, 1);
    assert.equal(state.status, expected);
    assert.equal(state.title, "Corregida");
  }
});

test("una práctica basada en una lección con observaciones no se da por aprobada", async () => {
  const { state, deps } = practice({}, "needs_review");
  await generateReinforcement(PRACTICE.id, deps);
  assert.equal(state.status, "needs_review");
});

test("si los agentes fallan, la práctica se reintenta y termina en failed", async () => {
  const { state, events, deps } = practice({ reforzar: async () => Promise.reject(new Error("modelo caído")) });
  const job: Job = { type: "reinforcement", reinforcementId: PRACTICE.id };
  await assert.rejects(processJob(job, { lastAttempt: false }, deps));
  assert.equal(state.status, "generating");
  await assert.rejects(processJob(job, { lastAttempt: true }, deps));
  assert.equal(state.status, "failed");
  assert.ok(events.includes("retry: Reintentando la práctica de refuerzo"));
  assert.equal(events.at(-1), "error: No se pudo preparar la práctica de refuerzo");
  assert.ok(events.every((event) => !event.includes("modelo caído")));
});
