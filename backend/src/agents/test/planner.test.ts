import assert from "node:assert/strict";
import test from "node:test";
import { planFixture } from "@deskathon/contracts/fixtures";
import { CoursePlanError, planearCurso } from "../index";
import { jsonModel } from "./helpers";

test("planea ambos temas con objetivos específicos y envía nivel y número al modelo", async () => {
  const probabilityPlan = {
    title: "Probabilidad condicional", summary: "Del espacio muestral a Bayes.",
    units: [
      { title: "Condicionar el espacio muestral", objective: "Calcular P(A|B) con P(B)>0 en una tabla de frecuencias." },
      { title: "Independencia", objective: "Comparar P(A|B) con P(A) para decidir si A y B son independientes." },
      { title: "Teorema de Bayes", objective: "Aplicar Bayes para actualizar la probabilidad de una hipótesis tras una observación." },
    ],
  };
  for (const [topic, plan] of [["Punteros en C", planFixture], ["Probabilidad condicional", probabilityPlan]] as const) {
    const model = jsonModel(plan);
    const input = { topic, level: "beginner" as const, lessonCount: 3 };
    assert.deepEqual(await planearCurso(input, { model }), plan);
    const request = model.doGenerateCalls[0]!;
    assert.equal(request.responseFormat?.type, "json");
    assert.ok(JSON.stringify(request.prompt).includes(JSON.stringify(input).replaceAll('"', '\\"')));
    assert.ok(plan.units.every((unit) => unit.objective.trim().length > 20));
  }
});

test("respeta los límites de unidades y transmite cada nivel", async () => {
  for (const [level, lessonCount] of [["beginner", 1], ["intermediate", 5], ["advanced", 20]] as const) {
    const plan = { ...planFixture, units: Array.from({ length: lessonCount }, (_, i) => ({
      title: `Aplicación ${i + 1}`, objective: `Resolver el problema ${i + 1} usando probabilidad condicional.`,
    })) };
    const model = jsonModel(plan);
    assert.equal((await planearCurso({ topic: "Probabilidad condicional", level, lessonCount }, { model })).units.length, lessonCount);
    assert.ok(JSON.stringify(model.doGenerateCalls[0]!.prompt).includes(level));
  }
});

test("un número incorrecto produce un error recuperable sin inventar ni truncar unidades", async () => {
  for (const lessonCount of [2, 4]) {
    await assert.rejects(planearCurso({ topic: "Punteros en C", level: "beginner", lessonCount }, {
      model: jsonModel(planFixture),
    }), (error: unknown) => error instanceof CoursePlanError && error.expected === lessonCount && error.actual === 3);
  }
});

test("rechaza entradas inválidas antes de llamar al modelo y planes que no se puedan integrar", async () => {
  for (const lessonCount of [0, 21, 1.5]) {
    const model = jsonModel(planFixture);
    await assert.rejects(planearCurso({ topic: "Punteros en C", level: "beginner", lessonCount }, { model }));
    assert.equal(model.doGenerateCalls.length, 0);
  }
  for (const units of [
    [planFixture.units[0]!, planFixture.units[0]!],
    [{ title: "x".repeat(301), objective: "Obtener una dirección en C." }],
    [{ title: "Direcciones", objective: "x".repeat(2001) }],
  ]) {
    await assert.rejects(planearCurso({ topic: "Punteros en C", level: "beginner", lessonCount: units.length }, {
      model: jsonModel({ ...planFixture, units }),
    }));
  }
});
