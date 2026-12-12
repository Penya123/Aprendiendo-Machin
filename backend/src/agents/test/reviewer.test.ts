import assert from "node:assert/strict";
import test from "node:test";
import type { Review } from "@deskathon/contracts";
import { revisarLeccion } from "../reviewer";
import { sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput } from "./helpers";

const approval: Review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };

test("revisa el borrador, quiz y evidencia con el esquema compartido", async () => {
  const model = jsonModel(approval);
  const result = await revisarLeccion({ ...lessonInput, sources, lesson: supportedLesson }, { model });
  assert.deepEqual(result, approval);
  const prompt = JSON.stringify(model.doGenerateCalls[0]!.prompt);
  assert.ok(prompt.includes(supportedLesson.questions[0]!.explanation));
  assert.ok(prompt.includes(sources[0]!.excerpts[0]!));
  assert.equal(model.doGenerateCalls[0]!.responseFormat?.type, "json");
});

test("una aprobación del modelo no oculta fragmentos inventados", async () => {
  const lesson = structuredClone(supportedLesson);
  lesson.citations[0]!.excerpt = "Inventado";
  const review = await revisarLeccion({ ...lessonInput, sources, lesson }, { model: jsonModel(approval) });
  assert.equal(review.approved, false);
  assert.equal(review.needsMoreEvidence, true);
  assert.match(review.missingEvidence!, /literalmente/);
  assert.equal(review.corrections[0]!.target, "citations");
});

test("conserva correcciones que solo requieren volver al Diseñador", async () => {
  const expected: Review = { approved: false, needsMoreEvidence: false, missingEvidence: null,
    corrections: [{ target: "example", excerpt: null, issue: "El ejemplo usa un nombre no declarado.", suggestion: "Usar x." }] };
  assert.deepEqual(await revisarLeccion({ ...lessonInput, sources, lesson: supportedLesson }, {
    model: jsonModel(expected),
  }), expected);
});

test("rechaza aprobaciones contradictorias y aporta una corrección si falta", async () => {
  for (const output of [
    { ...approval, needsMoreEvidence: true },
    { ...approval, missingEvidence: "Faltan condiciones de validez." },
    { ...approval, corrections: [{ target: "quiz", excerpt: null, issue: "Respuesta ambigua", suggestion: "Precisar" }] },
    { ...approval, approved: false },
  ]) {
    const review = await revisarLeccion({ ...lessonInput, sources, lesson: supportedLesson }, { model: jsonModel(output) });
    assert.equal(review.approved, false);
    assert.ok(review.corrections.length > 0);
    if (review.needsMoreEvidence) assert.ok(review.missingEvidence?.length);
  }
});
