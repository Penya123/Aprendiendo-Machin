import assert from "node:assert/strict";
import test from "node:test";
import { courseGeneratingFixture, courseReadyFixture, unitReinforcedFixture } from "@deskathon/contracts/fixtures";
import type { GetCourseResponse, GetUnitResponse } from "@deskathon/contracts";
import { exportDeskaCourse } from "../src/lib/deska";
import { readAction, validCourse } from "../../deska-panel/course.js";
import example from "../../deska-panel/demo.js";
import manifest from "../../deska-panel/panel.json";
import { punterosEnC } from "../src/lib/fixtures/punteros-en-c";

test("el curso de prueba del Marketplace coincide con las tres fichas de la web", () => {
  assert.equal(example.demo, true);
  assert.ok(validCourse(example));
  assert.equal(example.title, punterosEnC.title);
  assert.deepEqual(example.lessons, punterosEnC.units.map((unit, index) => ({
    position: index + 1,
    title: unit.title,
    objective: unit.objective,
    lessonMarkdown: unit.lessonMarkdown,
    exampleMarkdown: unit.exampleMarkdown,
    exercise: unit.exercise,
    sources: unit.sources.map(({ ref, title, url }) => ({ ref, title, url })),
    citations: unit.citations.map(({ sourceRef, claim, excerpt }) => ({ ref: sourceRef, claim, excerpt })),
  })));
});

function exportFixture(course: GetCourseResponse = courseGeneratingFixture, changes: Partial<GetUnitResponse> = {}) {
  return exportDeskaCourse({
    getCourse: async () => course,
    getUnit: async (id) => {
      const unit = course.units.find((item) => item.id === id);
      assert.equal(unit?.status, "ready", "Solo se deben consultar las lecciones listas");
      return { ...unitReinforcedFixture, ...unit, ...changes };
    },
  }, course.id, true);
}

test("exporta contenido aprobado, fuentes y citas sin datos de sesión, quiz ni práctica personal", async () => {
  const file = await exportFixture();
  assert.ok(validCourse(JSON.parse(JSON.stringify(file))));
  assert.equal(file.callNumber, "PC");
  assert.equal(file.lessons.length, 1);
  assert.deepEqual(file.lessons[0].exercise, unitReinforcedFixture.exercise);
  assert.equal(file.lessons[0].citations[0].ref, "S1");
  assert.doesNotMatch(JSON.stringify(file), /"id"|courseId|sourceId|questions|latestResult|reinforcements|correctOptionId|events|access_token/);
});

test("conserva los números del índice parcial y no confunde la tercera lección con la segunda", async () => {
  const course = structuredClone(courseReadyFixture);
  course.units[1].status = "needs_review";
  course.units.reverse();
  const file = await exportFixture(course);
  const index = readAction(file, "listar_lecciones", undefined);
  assert.deepEqual(index, {
    titulo: course.title, demo: true,
    lecciones: [1, 3].map((numero) => ({ numero, titulo: courseReadyFixture.units[numero - 1].title })),
  });
  const missing = readAction(file, "leer_leccion", 2);
  const third = readAction(file, "leer_leccion", 3);
  assert.ok("error" in missing && missing.error);
  assert.ok("numero" in third);
  assert.equal(third.numero, 3);
});

test("descarta un curso vacío, una revisión concurrente y una lección de otro curso", async () => {
  await assert.rejects(exportFixture({ ...courseGeneratingFixture, units: [] }), /listas/);
  await assert.rejects(exportFixture(undefined, { status: "needs_review" }), /cambió/);
  await assert.rejects(exportFixture(undefined, { courseId: "otro" }), /cambió/);
  await assert.rejects(exportFixture(undefined, { exercise: null }), /cambió/);
  await assert.rejects(exportFixture(undefined, { sources: [] }), /fuente/);
});

test("rechaza una versión ajena, campos privados, referencias rotas y URL que no son web", async () => {
  const file = await exportFixture();
  assert.equal(validCourse(null), false);
  assert.equal(validCourse({ ...file, version: 2 }), false);
  assert.equal(validCourse({ ...file, token: "extra" }), false);
  assert.equal(validCourse({ ...file, lessons: [...file.lessons, ...file.lessons] }), false);
  const lesson = file.lessons[0];
  lesson.sources[0].url = "file:///ejemplo";
  assert.equal(validCourse(file), false);
  lesson.sources[0].url = "https://example.org";
  lesson.citations[0].ref = "S99";
  assert.equal(validCourse(file), false);
});

test("MCP entrega el ejercicio y las fuentes, y divide el Markdown largo sin perder caracteres", async () => {
  const lessonMarkdown = "a".repeat(3999) + "📚 más contenido [S1]";
  const file = await exportFixture(undefined, { lessonMarkdown });
  const result = readAction(file, "leer_leccion", 1);
  assert.ok("contenido" in result);
  assert.equal(result.contenido.join(""), lessonMarkdown);
  assert.equal(result.contenido[0].length, 3999);
  assert.equal(result.ejercicio.enunciado, unitReinforcedFixture.exercise?.prompt);
  assert.equal(result.fuentes[0].url, unitReinforcedFixture.sources[0].url);
  assert.equal(result.citas[0].fragmento, unitReinforcedFixture.citations[0].excerpt);
  const empty = readAction(null, "listar_lecciones", undefined);
  assert.ok("error" in empty && empty.error);
  file.lessons[0].lessonMarkdown = "<".repeat(12000);
  const tooLong = readAction(file, "leer_leccion", 1);
  assert.ok("error" in tooLong && tooLong.error);
  assert.match(tooLong.error, /límite/);
});

test("el manifiesto solo solicita agent y declara dos lecturas y una selección", () => {
  assert.equal(manifest.sdk, 8);
  assert.deepEqual(manifest.permissions, ["agent"]);
  assert.ok(!("network" in manifest || "embeds" in manifest || "account" in manifest));
  assert.deepEqual(manifest.agent.actions.map(({ name, kind, output }) => [name, kind, !!output]), [
    ["listar_lecciones", "read", true],
    ["leer_leccion", "read", true],
    ["abrir_leccion", "write", false],
  ]);
});
