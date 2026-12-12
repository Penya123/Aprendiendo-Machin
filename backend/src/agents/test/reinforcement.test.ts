import assert from "node:assert/strict";
import test from "node:test";
import { reinforcementSchema, reviewSchema, type Review } from "@deskathon/contracts";
import { generarRefuerzo, redactarRefuerzo, revisarRefuerzo } from "../index";
import { reinforcementInputSchema } from "../reinforcement";
import { reinforcementInputExample as input, reinforcementOutputExample as output } from "../examples/reinforcement-fixture";
import { assertUnsupportedClaimDetected, unsupportedClaim } from "../examples/unsupported";
import { jsonModel, modelSequence } from "./helpers";
import { supportedLesson } from "./fixtures";

test("los ejemplos de entrada y salida para Evaluación cumplen los contratos", () => {
  assert.deepEqual(reinforcementInputSchema.parse(input), input);
  assert.deepEqual(reinforcementSchema.parse(output.reinforcement), output.reinforcement);
  assert.deepEqual(reviewSchema.parse(output.review), output.review);
});

test("redacta con el error, lección y fuentes, sin UUID, distractores ni metadatos", async () => {
  const model = jsonModel(output.reinforcement);
  assert.deepEqual(await redactarRefuerzo({ ...input, approvedLesson: supportedLesson }, { model }), output.reinforcement);
  const request = model.doGenerateCalls[0]!;
  const userMessage = request.prompt.find((message) => message.role === "user");
  assert.ok(userMessage?.role === "user");
  const text = userMessage.content.find((part) => part.type === "text");
  assert.ok(text?.type === "text");
  const prompt = JSON.parse(text.text);
  assert.equal(prompt.failedObjective, input.failedObjective);
  assert.equal(prompt.selectedOption, input.selectedOption);
  assert.equal(prompt.approvedLesson.exampleMarkdown, supportedLesson.exampleMarkdown);
  assert.deepEqual(prompt.sources[0].excerpts, input.sources[0]!.excerpts);
  assert.equal("id" in prompt.sources[0], false);
  assert.equal("questions" in prompt.approvedLesson, false);
  assert.equal(request.responseFormat?.type, "json");
});

test("genera y revisa una práctica antes de devolverla a Evaluación", async () => {
  const model = modelSequence(jsonModel(output.reinforcement), jsonModel(output.review));
  assert.deepEqual(await generarRefuerzo(input, { model }), output);
  assert.equal(model.doGenerateCalls.length, 2);
  const reviewPrompt = JSON.stringify(model.doGenerateCalls[1]!.prompt);
  assert.ok(reviewPrompt.includes(input.failedObjective));
  assert.ok(reviewPrompt.includes(input.selectedOption));
  assert.ok(reviewPrompt.includes("solution"));
  assert.ok(reviewPrompt.includes(input.sources[0]!.excerpts[0]!));
});

test("devuelve el borrador rechazado y las correcciones de objetivo o solución, sin ocultarlas", async () => {
  for (const correction of [
    { target: "lesson" as const, excerpt: null, issue: "La explicación no atiende la confusión entre & y *.", suggestion: "Contrastar dirección con valor." },
    { target: "exercise" as const, excerpt: null, issue: "La solución usa *x aunque x es un entero.", suggestion: "Usar &x para inicializar p y *p para acceder al entero." },
  ]) {
    const review: Review = { ...output.review, approved: false, corrections: [correction] };
    const result = await generarRefuerzo(input, {
      model: modelSequence(jsonModel(output.reinforcement), jsonModel(review)),
    });
    assert.deepEqual(result, { reinforcement: output.reinforcement, review });
  }
});

test("el caso sin respaldo llega al Revisor aunque use una ref existente", async () => {
  const reinforcement = { ...output.reinforcement, contentMarkdown: `${output.reinforcement.contentMarkdown}\n\n${unsupportedClaim} [S1]` };
  const expected: Review = { ...output.review, approved: false, corrections: [{
    target: "lesson", excerpt: null, issue: "La afirmación de 128 bytes no tiene respaldo en la lección ni en los fragmentos.",
    suggestion: "Eliminar la garantía sobre 128 bytes.",
  }] };
  const model = jsonModel(expected);
  const result = await revisarRefuerzo({ ...input, reinforcement }, { model });
  assertUnsupportedClaimDetected(result);
  assert.deepEqual(result, expected);
  assert.ok(JSON.stringify(model.doGenerateCalls[0]!.prompt).includes(unsupportedClaim));
});

test("impide aprobar refs ajenas en cualquier parte del refuerzo", async () => {
  for (const field of ["title", "contentMarkdown", "prompt", "hints", "solution"] as const) {
    const reinforcement = structuredClone(output.reinforcement);
    if (field === "title" || field === "contentMarkdown") reinforcement[field] += " [S99]";
    else if (field === "hints") reinforcement.exercise.hints.push("[S99]");
    else reinforcement.exercise[field] += " [S99]";
    const review = await revisarRefuerzo({ ...input, reinforcement }, { model: jsonModel(output.review) });
    assert.equal(review.approved, false);
    assert.match(JSON.stringify(review.corrections), /S99/);
  }
});

test("no aprueba resultados contradictorios ni rechazos sin correcciones", async () => {
  for (const review of [
    { ...output.review, approved: false },
    { ...output.review, needsMoreEvidence: true },
    { ...output.review, missingEvidence: "Falta evidencia de la solución." },
    { ...output.review, corrections: [{ target: "exercise" as const, excerpt: null, issue: "Solución incorrecta", suggestion: "Corregirla" }] },
  ]) {
    const checked = await revisarRefuerzo({ ...input, reinforcement: output.reinforcement }, { model: jsonModel(review) });
    assert.equal(checked.approved, false);
    assert.ok(checked.corrections.length > 0);
    if (checked.needsMoreEvidence) assert.ok(checked.missingEvidence?.length);
  }
});

test("rechaza entradas sin error, sin evidencia o ambiguas antes de llamar al modelo", async () => {
  for (const invalid of [
    { ...input, failedObjective: " " }, { ...input, selectedOption: " " },
    { ...input, sources: [] }, { ...input, sources: [...input.sources, ...input.sources] },
    { ...input, sources: [{ ...input.sources[0]!, excerpts: [] }] },
  ]) {
    const model = jsonModel(output.reinforcement);
    await assert.rejects(generarRefuerzo(invalid, { model }));
    assert.equal(model.doGenerateCalls.length, 0);
  }
});

test("permite corregir con el borrador y la revisión anterior", async () => {
  const review: Review = { ...output.review, approved: false, corrections: [{
    target: "exercise", excerpt: null, issue: "Falta una pista específica.", suggestion: "Contrastar &x con *p.",
  }] };
  const model = jsonModel(output.reinforcement);
  await redactarRefuerzo({ ...input, previousReinforcement: output.reinforcement, review }, { model });
  const prompt = JSON.stringify(model.doGenerateCalls[0]!.prompt);
  assert.ok(prompt.includes("previousReinforcement"));
  assert.ok(prompt.includes(review.corrections[0]!.issue));
});
