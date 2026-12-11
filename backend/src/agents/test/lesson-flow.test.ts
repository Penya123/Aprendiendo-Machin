import assert from "node:assert/strict";
import test from "node:test";
import type { Review } from "@deskathon/contracts";
import { runLessonExample, type ExampleResult } from "../examples/lesson-flow";
import { draftOutput, sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput, mockModel, modelSequence } from "./helpers";

const approval: Review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };

function researchModel(searchId = "search-1") {
  return mockModel([
    { type: "tool-call", toolCallId: searchId, toolName: "parallel_search", providerExecuted: true,
      input: JSON.stringify({ objective: lessonInput.objective }) },
    { type: "tool-result", toolCallId: searchId, toolName: "parallel_search",
      result: { search_id: searchId, results: sources.map(({ title, url, excerpts }) => ({ title, url, excerpts })) } },
  ]);
}

function invalidLesson() {
  const lesson = structuredClone(supportedLesson);
  lesson.lessonMarkdown += " [S99]";
  return lesson;
}

test("corrige una cita inválida una vez y conserva los resultados de cada paso", async () => {
  const model = modelSequence(researchModel(), jsonModel(draftOutput(invalidLesson())), jsonModel(draftOutput(supportedLesson)), jsonModel(approval));
  const checkpoints: ExampleResult[] = [];
  const result = await runLessonExample(lessonInput, { model }, async (step) => { checkpoints.push(structuredClone(step)); });
  assert.equal(result.status, "ready");
  assert.equal(result.revisionRound, 1);
  assert.equal(model.doGenerateCalls.length, 4);
  assert.equal(checkpoints[0]!.lesson, null);
  assert.equal(checkpoints[0]!.research.sources.length, 1);
  assert.ok(checkpoints.some((step) => step.citationCorrections.length > 0 && step.review === null));
  const correctionPrompt = JSON.stringify(model.doGenerateCalls[2]!.prompt);
  assert.ok(correctionPrompt.includes("[S99]"));
  assert.ok(correctionPrompt.includes("no tiene fuente y cita válidas"));
});

test("un segundo fallo de citas queda en needs_review y no se presenta como revisión del modelo", async () => {
  const model = modelSequence(researchModel(), jsonModel(draftOutput(invalidLesson())), jsonModel(draftOutput(invalidLesson())));
  const result = await runLessonExample(lessonInput, { model });
  assert.equal(result.status, "needs_review");
  assert.equal(result.revisionRound, 1);
  assert.equal(result.review, null);
  assert.ok(result.citationCorrections.length > 0);
  assert.equal(model.doGenerateCalls.length, 3);
});

test("vuelve a investigar si el Revisor pide evidencia y redacta con las fuentes nuevas", async () => {
  const rejection: Review = { approved: false, needsMoreEvidence: true,
    missingEvidence: "Condiciones de validez de la desreferencia.",
    corrections: [{ target: "lesson", issue: "Faltan condiciones de validez.", suggestion: "Buscar respaldo." }] };
  const model = modelSequence(researchModel(), jsonModel(draftOutput(supportedLesson)), jsonModel(rejection),
    researchModel("search-2"), jsonModel(draftOutput(supportedLesson)), jsonModel(approval));
  const result = await runLessonExample(lessonInput, { model });
  assert.equal(result.status, "ready");
  assert.deepEqual(result.research.searchIds, ["search-2"]);
  assert.ok(JSON.stringify(model.doGenerateCalls[3]!.prompt).includes(rejection.missingEvidence!));
  const draftPrompt = JSON.stringify(model.doGenerateCalls[4]!.prompt);
  assert.ok(draftPrompt.includes(result.research.sources[0]!.url));
  assert.equal(draftPrompt.includes(result.research.sources[0]!.id), false);
});
