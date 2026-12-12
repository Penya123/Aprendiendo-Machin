import assert from "node:assert/strict";
import test from "node:test";
import { investigarLeccion, investigarTemario } from "../researcher";
import { NoEvidenceError } from "../types";
import { lessonInput, mockModel } from "./helpers";

function searchModel(result:
  | { search_id: string; results: typeof page[] }
  | { error: string; message: string },
) {
  return mockModel([
    {
      type: "tool-call", toolCallId: "search-1", toolName: "parallel_search",
      input: JSON.stringify({ objective: lessonInput.objective, search_queries: ["C address dereference"] }),
      providerExecuted: true,
    },
    { type: "tool-result", toolCallId: "search-1", toolName: "parallel_search", result },
  ]);
}

// Datos simulados para comprobar el adaptador; no son evidencia para una lección real.
const page = {
  title: "Manual de pruebas", url: "https://example.org/c-pointers",
  excerpts: ["The unary & operator yields the address of its operand."],
};

test("conserva fragmentos nativos y asigna IDs y refs sin pedirlos al modelo", async () => {
  const model = searchModel({ search_id: "real-tool-shape", results: [page, page,
    { ...page, url: "javascript:alert(1)" },
    { ...page, url: "https://example.org/no-excerpts", excerpts: [] },
  ] });
  const result = await investigarLeccion(lessonInput, { model });
  assert.deepEqual(result.searchIds, ["real-tool-shape"]);
  assert.equal(result.sources.length, 1);
  const source = result.sources[0]!;
  assert.equal(source.ref, "S1");
  assert.match(source.id, /^[0-9a-f-]{36}$/);
  assert.equal(source.title, page.title);
  assert.equal(source.url, page.url);
  assert.deepEqual(source.excerpts, page.excerpts);
  assert.deepEqual(JSON.parse(source.query).search_queries, ["C address dereference"]);
  assert.deepEqual(model.doGenerateCalls[0]!.toolChoice, { type: "tool", toolName: "parallel_search" });
});

test("falla ante búsqueda vacía o error de Parallel sin inventar fuentes", async () => {
  // Sin resultados no es un fallo técnico: el workflow no debe reintentar la misma búsqueda.
  await assert.rejects(investigarLeccion(lessonInput, { model: searchModel({ search_id: "empty", results: [] }) }), NoEvidenceError);
  await assert.rejects(investigarLeccion(lessonInput, { model: searchModel({ error: "rate_limit", message: "Try later" }) }),
    (error: unknown) => !(error instanceof NoEvidenceError));
});

test("no acepta fuentes escritas en texto por el modelo", async () => {
  await assert.rejects(investigarLeccion(lessonInput, {
    model: mockModel([{ type: "text", text: JSON.stringify({ results: [page] }) }]),
  }));
});

test("investiga conceptos y prerrequisitos del tema y nivel con la respuesta nativa", async () => {
  const model = searchModel({ search_id: "outline-search", results: [page] });
  const result = await investigarTemario({ topic: "Probabilidad y estadística", level: "intermediate" }, { model });
  assert.equal(result.sources[0]!.url, page.url);
  assert.deepEqual(result.searchIds, ["outline-search"]);
  const prompt = JSON.stringify(model.doGenerateCalls[0]!.prompt);
  assert.match(prompt, /prerrequisitos/);
  assert.match(prompt, /intermediate/);
  assert.match(prompt, /Probabilidad y estadística/);
  assert.doesNotMatch(prompt, /lessonCount/);
});
