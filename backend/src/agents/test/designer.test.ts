import assert from "node:assert/strict";
import test from "node:test";
import { NoObjectGeneratedError } from "ai";
import { redactarLeccion } from "../designer";
import { LessonEvidenceError } from "../evidence";
import { draftOutput, sources, supportedLesson } from "./fixtures";
import { jsonModel, lessonInput } from "./helpers";

test("genera con el esquema compartido y transmite fuentes y objetivo", async () => {
  const model = jsonModel(draftOutput(supportedLesson));
  assert.deepEqual(await redactarLeccion({ ...lessonInput, sources }, { model }), supportedLesson);
  const request = model.doGenerateCalls[0]!;
  assert.equal(request.responseFormat?.type, "json");
  assert.ok(JSON.stringify(request.prompt).includes(sources[0]!.excerpts[0]!));
  assert.ok(JSON.stringify(request.prompt).includes(lessonInput.objective));
  assert.equal(JSON.stringify(request.prompt).includes(sources[0]!.id), false);
  assert.ok(JSON.stringify(request.responseFormat).includes(sources[0]!.ref));
});

test("rechaza marcadores sin cita y citas sin marcador en el contenido", async () => {
  for (const mutate of [
    (lesson: typeof supportedLesson) => { lesson.lessonMarkdown += " [S99]"; },
    (lesson: typeof supportedLesson) => {
      lesson.lessonMarkdown = lesson.lessonMarkdown.replaceAll("[S1]", "");
      lesson.exampleMarkdown = lesson.exampleMarkdown.replaceAll("[S1]", "");
      lesson.exercise.solution = lesson.exercise.solution.replaceAll("[S1]", "");
      lesson.questions[0]!.explanation = lesson.questions[0]!.explanation.replaceAll("[S1]", "");
    },
  ]) {
    const lesson = structuredClone(supportedLesson);
    mutate(lesson);
    await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(draftOutput(lesson)) }), LessonEvidenceError);
  }
});

test("el esquema rechaza un ID de pasaje inexistente o perteneciente a otra fuente", async () => {
  const secondSource = { ...sources[0]!, id: "20000000-0000-4000-8000-000000000002",
    ref: "S2", url: "https://example.org/another", excerpts: ["A different source excerpt."] };
  for (const citation of [
    { sourceRef: "S1", claim: "Sin respaldo", excerptId: "E999" },
    { sourceRef: "S2", claim: "Sin respaldo", excerptId: "E2" },
  ]) {
    const output = draftOutput(supportedLesson);
    output.citations[0] = citation;
    await assert.rejects(redactarLeccion({ ...lessonInput, sources: [...sources, secondSource] }, { model: jsonModel(output) }),
      (error: unknown) => NoObjectGeneratedError.isInstance(error));
  }
});

test("el esquema con varias fuentes usa anyOf, compatible con las salidas estructuradas", async () => {
  const secondSource = { ...sources[0]!, id: "20000000-0000-4000-8000-000000000002",
    ref: "S2", url: "https://example.org/another" };
  const model = jsonModel(draftOutput(supportedLesson));
  await redactarLeccion({ ...lessonInput, sources: [...sources, secondSource] }, { model });
  const schema = JSON.stringify(model.doGenerateCalls[0]!.responseFormat);
  assert.ok(schema.includes('"anyOf"'));
  assert.equal(schema.includes('"oneOf"'), false);
  assert.ok(schema.includes('"excerptId"'));
  assert.equal(schema.includes(sources[0]!.excerpts[0]!), false);
});

test("el esquema de generación impide usar refs ajenas o UUID como sourceRef", async () => {
  for (const sourceRef of ["S99", sources[0]!.id]) {
    const lesson = structuredClone(supportedLesson);
    lesson.citations[0]!.sourceRef = sourceRef;
    await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(draftOutput(lesson)) }),
      (error: unknown) => NoObjectGeneratedError.isInstance(error));
  }
});

test("rechaza preguntas cuya respuesta no corresponde a ninguna opción", async () => {
  const lesson = structuredClone(supportedLesson);
  lesson.questions[0]!.correctOptionIndex = 99;
  await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(draftOutput(lesson)) }));
});

test("rechaza fuentes ambiguas y lecciones sin citas antes de integrarlas", async () => {
  await assert.rejects(redactarLeccion({ ...lessonInput, sources: [...sources, ...sources] }, { model: jsonModel(draftOutput(supportedLesson)) }));
  await assert.rejects(redactarLeccion({ ...lessonInput, sources }, { model: jsonModel(draftOutput({ ...supportedLesson, citations: [] })) }));
});
