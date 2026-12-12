import assert from "node:assert/strict";
import test from "node:test";
import { redactarLeccion } from "../designer";
import { revisarLeccion } from "../reviewer";
import { draftOutput, sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput } from "./helpers";

const mergeWith = { title: "Modificar un valor con *p", objective: "Usar *p para modificar una variable." };
const approval = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };

/** Todo lo que recibió el modelo en su primera llamada. */
async function sentBy(scope: { compact?: boolean; mergeWith?: typeof mergeWith }, agent: "designer" | "reviewer") {
  const model = jsonModel(agent === "designer" ? draftOutput(supportedLesson) : approval);
  if (agent === "designer") await redactarLeccion({ ...lessonInput, ...scope, sources }, { model });
  else await revisarLeccion({ ...lessonInput, ...scope, lesson: supportedLesson, sources }, { model });
  return JSON.stringify(model.doGenerateCalls[0]!.prompt);
}

test("una lección normal no recibe instrucciones de compactar ni fusionar", async () => {
  for (const agent of ["designer", "reviewer"] as const) {
    assert.doesNotMatch(await sentBy({}, agent), /VERSIÓN COMPACTA|LECCIÓN COMBINADA|mergeWith/);
  }
});

test("compactar y fusionar llegan al Diseñador y al Revisor, con el segundo objetivo", async () => {
  for (const agent of ["designer", "reviewer"] as const) {
    const compact = await sentBy({ compact: true }, agent);
    assert.match(compact, /VERSIÓN COMPACTA/);
    assert.doesNotMatch(compact, /LECCIÓN COMBINADA/);
    const merged = await sentBy({ compact: true, mergeWith }, agent);
    assert.match(merged, /LECCIÓN COMBINADA/);
    assert.ok(merged.includes(mergeWith.objective));
    assert.ok(merged.includes(lessonInput.objective));
  }
});

test("el fragmento que objetó el Revisor llega al Diseñador", async () => {
  const model = jsonModel(draftOutput(supportedLesson));
  await redactarLeccion({ ...lessonInput, sources, previousLesson: supportedLesson, review: {
    approved: false, needsMoreEvidence: false, missingEvidence: null,
    corrections: [{ target: "lesson", excerpt: "todo puntero ocupa 8 bytes", issue: "Sin respaldo", suggestion: "Quitarlo" }],
  } }, { model });
  assert.ok(JSON.stringify(model.doGenerateCalls[0]!.prompt).includes("todo puntero ocupa 8 bytes"));
});

test("Diseñador y Revisor separan requisitos accesorios de conceptos esenciales en índices antiguos", async () => {
  for (const agent of ["designer", "reviewer"] as const) {
    const prompt = await sentBy({ compact: true }, agent);
    assert.match(prompt, /requisitos accesorios/);
    assert.match(prompt, /no reescribas ni reemplaces el objetivo/);
    assert.match(prompt, /No declares cubierto un objetivo que perdió una parte esencial/);
    assert.match(prompt, /efecto sobre el oro/);
  }
});

test("los conceptos anteriores sin cubrir llegan al Diseñador y al Revisor dentro de la llamada existente", async () => {
  const uncoveredObjectives = ["Distinguir una dirección del valor apuntado."];
  for (const agent of ["designer", "reviewer"] as const) {
    const model = jsonModel(agent === "designer" ? draftOutput(supportedLesson) : approval);
    const context = { ...lessonInput, sources, uncoveredObjectives };
    if (agent === "designer") await redactarLeccion(context, { model });
    else await revisarLeccion({ ...context, lesson: supportedLesson }, { model });
    const request = JSON.stringify(model.doGenerateCalls[0]!.prompt);
    assert.ok(request.includes(uncoveredObjectives[0]!));
    assert.match(request, /prerrequisitos/);
    assert.equal(model.doGenerateCalls.length, 1);
  }
});
