import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UnitSummary } from "../src/lib/contracts";
import { CourseIndex } from "../src/components/CourseIndex";

const units: UnitSummary[] = ["queued", "generating", "ready", "needs_review", "failed"].map((status, i) => ({
  id: `unit-${i}`, position: i + 1, title: `Título ${status}`, objective: `Objetivo ${status}`,
  status: status as UnitSummary["status"],
}));
const render = (items: UnitSummary[]) => renderToStaticMarkup(createElement(CourseIndex, {
  courseId: "course", topic: "Punteros en C", units: items,
}));

test("solo renderiza fichas y enlaces ready, conservando su posición", () => {
  const html = render(units);
  assert.equal((html.match(/<li /g) ?? []).length, 1);
  assert.match(html, /href="\/courses\/course\/units\/unit-2"/);
  assert.doesNotMatch(html, /PC\.3|Lección 3/);
  for (const status of ["queued", "generating", "needs_review", "failed"]) {
    assert.ok(!html.includes(`Título ${status}`));
    assert.ok(!html.includes(`Objetivo ${status}`));
  }
});

test("una actualización del sondeo agrega la ficha recién aprobada y conserva las anteriores", () => {
  const initial = render(units);
  const updated = render(units.map(unit => unit.id === "unit-0" ? { ...unit, status: "ready" } : unit));
  assert.ok(!initial.includes('href="/courses/course/units/unit-0"'));
  assert.equal((updated.match(/<li /g) ?? []).length, 2);
  assert.match(updated, /href="\/courses\/course\/units\/unit-0"/);
  assert.match(updated, /href="\/courses\/course\/units\/unit-2"/);
});

test("sin aprobadas no hay fichas ni enlaces", () => {
  assert.ok(!render(units.filter(unit => unit.status !== "ready")).includes("<li"));
});
