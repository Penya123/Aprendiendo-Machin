import assert from "node:assert/strict";
import test from "node:test";
import { redactarLeccion } from "../designer";
import { LessonEvidenceError } from "../evidence";
import { sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput } from "./helpers";

test("genera con el esquema compartido y transmite fuentes y objetivo", async () => {
  const model = jsonModel(supportedLesson);
  assert.deepEqual(await redactarLeccion({ ...lessonInput, sources }, { model }), supportedLesson);
  const request = model.doGenerateCalls[0]!;
  assert.equal(request.responseFormat?.type, "json");
  assert.ok(JSON.stringify(request.prompt).includes(sources[0]!.excerpts[0]!));
  assert.ok(JSON.stringify(request.prompt).includes(lessonInput.objective));
});

test("rechaza refs ajenas, fragmentos inventados y marcadores sin cita", async () => {
  for (const mutate of [
    (lesson: typeof supportedLesson) => { lesson.citations[0]!.sourceRef = "S99"; },
    (lesson: typeof supportedLesson) => { lesson.citations[0]!.excerpt = "Todos los punteros son seguros."; },
    (lesson: typeof supportedLesson) => { lesson.lessonMarkdown += " [S99]"; },
    (lesson: typeof supportedLesson) => { lesson.citations.push({ ...lesson.citations[0]!, sourceRef: "S2" }); },
  ]) {
    const lesson = structuredClone(supportedLesson);
    mutate(lesson);
    await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(lesson) }), LessonEvidenceError);
  }
});

test("rechaza preguntas cuya respuesta no corresponde a ninguna opción", async () => {
  const lesson = structuredClone(supportedLesson);
  lesson.questions[0]!.correctOptionIndex = 99;
  await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(lesson) }));
});

test("rechaza fuentes ambiguas y lecciones sin citas antes de integrarlas", async () => {
  await assert.rejects(redactarLeccion({ ...lessonInput, sources: [...sources, ...sources] }, { model: jsonModel(supportedLesson) }));
  await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel({ ...supportedLesson, citations: [] }) }));
});
