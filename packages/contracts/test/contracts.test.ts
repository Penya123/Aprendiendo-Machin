import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import {
  createCourseRequestSchema,
  createQuizAttemptRequestSchema,
  getCourseResponseSchema,
  getUnitResponseSchema,
  lessonSchema,
  planSchema,
  reinforcementSchema,
  reviewSchema,
} from "@deskathon/contracts";
import {
  answerKeyFixture,
  attemptFailedFixture,
  attemptRequestFixture,
  courseReadyFixture,
  courseQueuedFixture,
  demoPlan,
  reinforcementReadyFixture,
  unitReadyFixture,
  unitReinforcedFixture,
} from "@deskathon/contracts/fixtures";
import unitReadyJson from "../src/fixtures/unit-ready.json";

test("los fixtures derivados cumplen el contrato", () => {
  getCourseResponseSchema.parse(courseReadyFixture);
  getCourseResponseSchema.parse(courseQueuedFixture);
  getUnitResponseSchema.parse(unitReinforcedFixture);
});

test("la unidad no revela las respuestas antes del intento", () => {
  const raw = JSON.stringify(unitReadyJson);
  assert.doesNotMatch(raw, /correctOption|isCorrect|explanation/);
  for (const answer of answerKeyFixture) assert.ok(!raw.includes(answer.explanation));

  const leaked = structuredClone(unitReadyFixture) as any;
  leaked.questions[0].correctOptionId = answerKeyFixture[0]!.correctOptionId;
  assert.doesNotMatch(JSON.stringify(getUnitResponseSchema.parse(leaked)), /correctOptionId/);
});

test("intento, clave de respuestas y resultado son coherentes", () => {
  const expected = attemptRequestFixture.answers.map(({ questionId, optionId }) => {
    const question = unitReadyFixture.questions.find((item) => item.id === questionId);
    const key = answerKeyFixture.find((item) => item.questionId === questionId);
    assert.ok(question && key);
    assert.equal(question.objective, key.objective);
    const optionIds = question.options.map((option) => option.id);
    assert.ok(optionIds.includes(optionId) && optionIds.includes(key.correctOptionId));
    const isCorrect = optionId === key.correctOptionId;
    return {
      questionId,
      selectedOptionId: optionId,
      isCorrect,
      correctOptionId: key.correctOptionId,
      explanation: key.explanation,
      failedObjective: isCorrect ? null : key.objective,
    };
  });
  assert.deepEqual(attemptFailedFixture.results, expected);
  assert.deepEqual(attemptFailedFixture.score, {
    correct: expected.filter((result) => result.isCorrect).length,
    total: expected.length,
  });
  const failed = expected.flatMap((result) => result.failedObjective ?? []);
  assert.deepEqual(attemptFailedFixture.reinforcements.map((item) => item.objective), failed);
  assert.equal(reinforcementReadyFixture.id, attemptFailedFixture.reinforcements[0]?.id);
});

test("las citas apuntan a fuentes de la unidad", () => {
  const sourceIds = unitReadyFixture.sources.map((source) => source.id);
  const refs = unitReadyFixture.sources.map((source) => source.ref);
  for (const citation of unitReadyFixture.citations) assert.ok(sourceIds.includes(citation.sourceId));
  for (const [, ref] of unitReadyFixture.lessonMarkdown!.matchAll(/\[(S\d+)\]/g)) {
    assert.ok(refs.includes(ref!));
  }
});

test("las entradas inválidas se rechazan", () => {
  assert.equal(createCourseRequestSchema.parse({ topic: "  Punteros en C " }).topic, "Punteros en C");
  assert.equal(createCourseRequestSchema.parse({ topic: "Punteros en C" }).level, "beginner");
  for (const level of ["beginner", "intermediate", "advanced"]) {
    assert.equal(createCourseRequestSchema.parse({ topic: "Punteros en C", level }).level, level);
  }
  assert.equal(createCourseRequestSchema.safeParse({ topic: "Punteros en C", level: "experto" }).success, false);
  assert.ok(!createCourseRequestSchema.safeParse({ topic: "   " }).success);
  assert.ok(!createCourseRequestSchema.safeParse({ topic: "a".repeat(201) }).success);
  const answer = attemptRequestFixture.answers[0]!;
  assert.ok(!createQuizAttemptRequestSchema.safeParse({ answers: [] }).success);
  assert.ok(!createQuizAttemptRequestSchema.safeParse({ answers: [answer, answer] }).success);
});

test("los esquemas de los agentes se convierten a JSON Schema sin campos opcionales", () => {
  const check = (node: any): void => {
    if (!node || typeof node !== "object") return;
    if (node.type === "object") {
      assert.deepEqual([...(node.required ?? [])].sort(), Object.keys(node.properties).sort());
      assert.equal(node.additionalProperties, false);
    }
    Object.values(node).forEach(check);
  };
  for (const schema of [planSchema, lessonSchema, reviewSchema, reinforcementSchema]) {
    check(z.toJSONSchema(schema));
  }
});

test("los planes simulados reflejan el alcance y el nivel sin imponer cantidad al agente real", () => {
  assert.equal(demoPlan("Operador de dirección en C").units.length, 1);
  assert.equal(demoPlan("Probabilidad y estadística", "intermediate").units.length, 6);
  for (const level of ["beginner", "intermediate", "advanced"] as const) {
    const plan = planSchema.parse(demoPlan("Probabilidad y estadística", level));
    assert.equal(new Set(plan.units.map(unit => unit.objective)).size, plan.units.length);
  }
});
