import assert from "node:assert/strict";
import test from "node:test";
import { planFixture } from "@deskathon/contracts/fixtures";
import { firstLessonResearch, type PlannedCourse } from "../src/agents/first-lesson-evidence";
import { createMockAgents } from "../src/workflows/agents";

const research = await createMockAgents({ delayMs: 0 }).investigarTemario({ topic: "Punteros en C" });
const selection = { objective: planFixture.units[0]!.objective, coversObjective: true,
  fragments: [{ sourceRef: research.sources[0]!.ref, excerptIndex: 0 }] };

test("reutiliza solo los fragmentos seleccionados, con sus IDs, refs y procedencia originales", () => {
  const extended = structuredClone(research);
  extended.sources[0]!.excerpts.push("Pasaje no seleccionado");
  const before = structuredClone(extended);
  const reusable = firstLessonResearch({ ...planFixture, firstLessonEvidence: selection }, extended)!;
  assert.deepEqual(reusable.sources, [research.sources[0]]);
  assert.deepEqual(reusable.searchIds, research.searchIds);
  assert.deepEqual(extended, before, "No modifica las fuentes originales");
});

test("exige cobertura y objetivo exactos, y descarta selecciones vacías, refs o pasajes inventados", () => {
  const invalid = [undefined, null, { ...selection, coversObjective: false },
    { ...selection, objective: planFixture.units[1]!.objective }, { ...selection, fragments: [] },
    { ...selection, fragments: [{ sourceRef: "S999", excerptIndex: 0 }] },
    { ...selection, fragments: [...selection.fragments, { sourceRef: "S1", excerptIndex: 999 }] },
    { ...selection, fragments: [{ sourceRef: "S1", excerptIndex: -1 }] }];
  for (const firstLessonEvidence of invalid) {
    assert.equal(firstLessonResearch({ ...planFixture, firstLessonEvidence } as PlannedCourse, research), null);
  }
});
