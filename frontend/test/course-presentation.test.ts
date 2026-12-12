import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { courseReadyFixture, courseQueuedFixture } from "@deskathon/contracts/fixtures";
import type { GetCourseResponse, UnitSummary } from "@deskathon/contracts";
import { CourseView } from "../src/components/CourseView";
import { GenerationProgress } from "../src/components/GenerationProgress";
import { LessonNavigation } from "../src/components/LessonNavigation";
import { ExportToDeska } from "../src/components/ExportToDeska";
import { lessonNeighbors } from "../src/lib/course-view";

const units: UnitSummary[] = Array.from({ length: 6 }, (_, i) => ({
  id: `unit-${i}`, position: i + 1, title: `Habilidad ${String.fromCharCode(65 + i)}`, objective: "Objetivo de estudio", status: "ready",
}));
const partial: GetCourseResponse = { ...courseReadyFixture, id: "course", title: "Curso de habilidades", initialLessonCount: 6,
  lessonCount: 6, status: "partial", error: "Objetivo sin cubrir: diagnóstico privado", units: units.map((unit, i) => i === 1 ? { ...unit, status: "failed" } : unit),
  events: [{ id: 1, unitId: null, agent: "system", step: "error", message: "Curso parcial: 5 de 6. Objetivo sin cubrir", createdAt: courseReadyFixture.createdAt }],
};
const fused: GetCourseResponse = { ...partial, status: "ready", lessonCount: 5, error: null,
  units: partial.units.filter(unit => unit.status === "ready").map((unit, i) => ({ ...unit, position: i + 1 })),
};
const render = (course: GetCourseResponse) => renderToStaticMarkup(createElement(CourseView, { course }));

test("una fusión y una lección fallida entregan la misma vista final con cinco fichas sin numerar", () => {
  const html = render(partial);
  assert.equal(html, render(fused), "Mismos títulos y enlaces: el estado interno no cambia la presentación");
  assert.match(html, /5 lecciones disponibles/);
  assert.match(html, />Empezar</);
  assert.equal((html.match(/<li /g) ?? []).length, 5);
  assert.doesNotMatch(html, /Parcial|parcial|Curso completo|Objetivo sin cubrir|5 de 6|Lección \d|PC\.\d/);
  assert.ok(!html.includes(units[1]!.title));
  assert.ok(!html.includes('href="/courses/course/units/unit-1"'));
  assert.ok(!html.includes("course-progress"));
});

test("el plan muestra hasta seis aunque la fusión reduzca el índice a cinco; no hay ratio de progreso", () => {
  const html = render({ ...fused, status: "generating" });
  assert.match(html, /El plan inicial contempla hasta 6 lecciones/);
  assert.doesNotMatch(html, /5 de 6|5 de 5|Parcial|parcial|Objetivo sin cubrir|Lección \d/);
  assert.ok(!/<progress[^>]*\bvalue=/.test(html));
  assert.match(render({ ...courseQueuedFixture }), /Preparando el plan del curso/);
});

test("sin lecciones aprobadas al finalizar muestra el mismo mensaje sin diagnósticos", () => {
  const html = render({ ...partial, status: "failed", units: units.map(unit => ({ ...unit, status: "failed" })) });
  assert.match(html, /No pudimos generar un curso sobre este tema/);
  assert.doesNotMatch(html, /Objetivo sin cubrir|Parcial|parcial|<li |course-progress/);
});

test("la actividad no vuelve a mostrar diagnósticos, números de lección ni estados finales", () => {
  const html = renderToStaticMarkup(createElement(GenerationProgress, { course: { ...partial, status: "generating" } }));
  assert.doesNotMatch(html, /Curso parcial|5 de 6|Objetivo sin cubrir/);
  assert.match(html, /Preparando contenido/);
  assert.doesNotMatch(html, /Investigador|Diseñador|Revisor|Sistema|<time|<li /, "Una sola frase, sin agentes ni horas");
  assert.doesNotMatch(renderToStaticMarkup(createElement(ExportToDeska, { courseId: "course" })), /de 6|parcial|Parcial/);
});

test("la navegación recorre solo aprobadas y salta los huecos de posición", () => {
  const { next } = lessonNeighbors(partial.units, "unit-0");
  assert.equal(next!.id, "unit-2");
  assert.equal(lessonNeighbors(partial.units, "unit-2").prev!.id, "unit-0");
  const html = renderToStaticMarkup(createElement(LessonNavigation, { course: partial, unitId: "unit-0" }));
  assert.match(html, /href="\/courses\/course\/units\/unit-2"/);
  assert.doesNotMatch(html, /unit-1|Lección \d|Preparando contenido/);
});
