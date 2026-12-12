import assert from "node:assert/strict";
import test from "node:test";
import { planFixture } from "@deskathon/contracts/fixtures";
import { planearCurso } from "../index";
import { sources } from "./fixtures";
import { jsonModel } from "./helpers";

const input = { topic: "Probabilidad y estadística", level: "intermediate" as const, sources };
const planWith = (count: number) => ({ ...planFixture, firstLessonEvidence: null, units: Array.from({ length: count }, (_, i) => ({
  title: `Bloque ${i + 1}`, objective: `Aplicar el concepto ${i + 1} a un problema de probabilidad y estadística.`,
})) });

test("el planificador recibe fragmentos y nivel, sin cantidad prefijada ni UUID", async () => {
  const model = jsonModel(planWith(6));
  assert.equal((await planearCurso(input, { model })).units.length, 6);
  const request = model.doGenerateCalls[0]!;
  const user = request.prompt.find(message => message.role === "user");
  assert.ok(user?.role === "user");
  const text = user.content.find(part => part.type === "text");
  assert.ok(text?.type === "text");
  const prompt = JSON.parse(text.text);
  assert.equal(prompt.level, "intermediate");
  assert.equal(prompt.topic, input.topic);
  assert.deepEqual(prompt.sources[0].excerpts, sources[0]!.excerpts.map((text, excerptIndex) => ({ text, excerptIndex })));
  assert.equal("lessonCount" in prompt, false);
  assert.equal("id" in prompt.sources[0], false);
  assert.equal(request.responseFormat?.type, "json");
});

test("acepta cantidades distintas dentro de 1–20 en los tres niveles", async () => {
  for (const [level, count] of [["beginner", 1], ["intermediate", 6], ["advanced", 20]] as const) {
    assert.equal((await planearCurso({ ...input, level }, { model: jsonModel(planWith(count)) })).units.length, count);
  }
});

test("mantiene Principiante por defecto y exige evidencia válida antes de llamar al modelo", async () => {
  const model = jsonModel(planWith(1));
  await planearCurso({ topic: "Operador de dirección en C", sources }, { model });
  assert.match(JSON.stringify(model.doGenerateCalls[0]!.prompt), /beginner/);
  const unused = jsonModel(planFixture);
  for (const invalid of [{ ...input, sources: [] }, { ...input, sources: [...sources, ...sources] }]) {
    await assert.rejects(planearCurso(invalid, { model: unused }));
  }
  assert.equal(unused.doGenerateCalls.length, 0);
});

test("rechaza índices vacíos, excesivos, duplicados o que no puedan entregarse a los agentes", async () => {
  for (const plan of [planWith(0), planWith(21),
    { ...planFixture, units: [planFixture.units[0]!, planFixture.units[0]!] },
    { ...planFixture, units: [{ title: "x".repeat(301), objective: "Aplicar una regla." }] },
    { ...planFixture, units: [{ title: "Regla", objective: "x".repeat(2001) }] },
  ]) await assert.rejects(planearCurso(input, { model: jsonModel({ ...plan, firstLessonEvidence: null }) }));
});

test("selecciona evidencia del primer objetivo dentro de la misma llamada de planificación", async () => {
  const plan = planWith(2);
  const selection = { objective: plan.units[0]!.objective, coversObjective: true,
    fragments: [{ sourceRef: sources[0]!.ref, excerptIndex: 0 }] };
  const model = jsonModel({ ...plan, firstLessonEvidence: selection });
  const result = await planearCurso(input, { model });
  assert.deepEqual(result.firstLessonEvidence, selection);
  assert.equal(model.doGenerateCalls.length, 1);
});

test("el planificador recibe la regla de habilidad demostrable y deja cantidades y formato para la actividad", async () => {
  const model = jsonModel(planWith(1));
  await planearCurso(input, { model });
  const request = JSON.stringify(model.doGenerateCalls[0]!.prompt);
  assert.match(request, /habilidad demostrable/);
  assert.match(request, /cantidades de/);
  assert.match(request, /formato de entrega van en la actividad/);
  assert.match(request, /No declares cubierto un objetivo que perdió una parte esencial/);
});
