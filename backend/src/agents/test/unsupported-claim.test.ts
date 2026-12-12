import assert from "node:assert/strict";
import test from "node:test";
import { reviewSchema, type Review } from "@deskathon/contracts";
import { citationProblems } from "../evidence";
import { assertUnsupportedClaimDetected, unsupportedClaim, withUnsupportedClaim } from "../examples/unsupported";
import { revisarLeccion } from "../reviewer";
import { sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput } from "./helpers";

test("el caso sin respaldo pasa la procedencia literal y llega al Revisor completo", async () => {
  const lesson = withUnsupportedClaim(supportedLesson, sources);
  assert.deepEqual(citationProblems(lesson, sources), []);
  assert.ok(lesson.lessonMarkdown.includes(unsupportedClaim));
  const rejection: Review = {
    approved: false, needsMoreEvidence: true,
    missingEvidence: "Una garantía de la norma C sobre el tamaño de los punteros en todas las implementaciones.",
    corrections: [{ target: "citations", excerpt: null, issue: `Sin respaldo: ${unsupportedClaim}`,
      suggestion: "Eliminar la afirmación de 128 bytes; el fragmento solo explica los operadores." }],
  };
  const model = jsonModel(rejection);
  const review = await revisarLeccion({ ...lessonInput, lesson, sources }, { model });
  assert.deepEqual(reviewSchema.parse(review), rejection);
  assert.doesNotThrow(() => assertUnsupportedClaimDetected(review));
  const sent = JSON.stringify(model.doGenerateCalls[0]!.prompt);
  assert.ok(sent.includes(unsupportedClaim));
  assert.ok(sent.includes(sources[0]!.excerpts[0]!));
});

test("la comprobación reproducible falla si el modelo aprueba o rechaza por otro motivo", () => {
  assert.throws(() => assertUnsupportedClaimDetected({
    approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [],
  }));
  assert.throws(() => assertUnsupportedClaimDetected({
    approved: false, needsMoreEvidence: false, missingEvidence: null,
    corrections: [{ target: "exercise", excerpt: null, issue: "Faltan pistas", suggestion: "Agregar pistas" }],
  }));
});
