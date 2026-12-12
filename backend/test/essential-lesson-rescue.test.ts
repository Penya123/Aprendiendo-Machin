import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import type { Lesson, Plan, Review } from "@deskathon/contracts";
import { NoEvidenceError, redactarLeccion, revisarLeccion, type LessonResearch } from "../src/agents";
import { draftOutput } from "../src/agents/test/fixtures";
import { jsonModel } from "../src/agents/test/helpers";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { initialState, parseState, type LessonState } from "../src/workflows/lesson-state";
import { startServer, until } from "./helpers/course-workflow";
import { createMemoryStore } from "./helpers/memory-store";

// Material sintético: verifica el workflow, no el conocimiento de un modelo ni reglas reales del juego.
const HIT = "El último golpe acaba con la vida restante del súbdito.";
const GOLD = "Dar el último golpe concede oro; este material no establece una cantidad fija.";
const ESSENTIAL = "Explicar el efecto del último golpe sobre el oro sin inventar cifras.";
const plan: Plan = { title: "Curso de prueba de seis lecciones", summary: "Recorrido sintético", units: [
  { title: "Leer la situación", objective: "Identificar las señales de la situación." },
  { title: "Last-hitting", objective: `Dar el último golpe a un súbdito en una serie de diez ejemplos y ${ESSENTIAL.toLowerCase()}` },
  { title: "Esperar o golpear", objective: "Decidir entre esperar y golpear con las señales del ejemplo." },
  { title: "Posición", objective: "Elegir una posición para la situación del ejemplo." },
  { title: "Comparar acciones", objective: "Comparar las acciones del ejemplo." },
  { title: "Explicar una decisión", objective: "Justificar una decisión con las señales aprendidas." },
] };
const second = plan.units[1]!;
const approval: Review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
const reject = (issue: string, missingEvidence: string | null, target: Review["corrections"][number]["target"] = "lesson"): Review => ({
  approved: false, needsMoreEvidence: missingEvidence !== null, missingEvidence,
  corrections: [{ target, excerpt: null, issue, suggestion: "Enseñar la habilidad esencial con la evidencia disponible." }],
});
const missingEssential = reject("Falta respaldo para el efecto sobre el oro.", ESSENTIAL);
// Simula un Revisor anterior que pidió buscar evidencia para un requisito accesorio del índice.
const accessoryRejection = reject("No hay diez escenarios respaldados.", "Evidencia para diez escenarios de práctica", "exercise");

function found(excerpts: string[]): LessonResearch {
  return { searchIds: [randomUUID()], sources: excerpts.map((text, i) => ({
    id: randomUUID(), ref: `S${i + 1}`, title: "[Sintética] Fuente del recorrido",
    url: `https://example.org/fixture/${randomUUID()}`, excerpts: [text], query: "consulta de prueba",
    retrievedAt: "2026-12-11T12:00:00.000Z",
  })) };
}

function lessonFor(input: Parameters<Agents["redactar"]>[0]): Lesson {
  const hit = input.sources.find(source => source.excerpts.includes(HIT))!;
  const gold = input.sources.find(source => source.excerpts.includes(GOLD));
  const next = input.mergeWith && input.sources.find(source => source.excerpts.includes(plan.units[2]!.objective));
  return {
    lessonMarkdown: `${HIT} [${hit.ref}]${gold ? `\n\n${GOLD} [${gold.ref}]` : ""}${next ? `\n\n${plan.units[2]!.objective} [${next.ref}]` : ""}`,
    exampleMarkdown: `Un ejemplo: espera la señal y da el golpe que acaba con la vida restante. [${hit.ref}]${gold ? ` ${GOLD} [${gold.ref}]` : ""}`,
    exercise: {
      prompt: input.compact ? "Explica en un ejemplo cuándo dar el último golpe y su efecto sobre el oro." : "Resuelve una serie de diez ejemplos.",
      hints: [`Identifica el golpe final. [${hit.ref}]`],
      solution: `Da el golpe que acaba con la vida restante. [${hit.ref}]${gold ? ` ${GOLD} [${gold.ref}]` : ""}`,
    },
    citations: input.sources.filter(source => source === hit || source === gold || source === next)
      .map(source => ({ sourceRef: source.ref, claim: source.excerpts[0]!, excerpt: source.excerpts[0]! })),
    questions: [
      { prompt: "¿Qué golpe debes identificar?", objective: second.objective, options: ["El último", "Uno cualquiera"],
        correctOptionIndex: 0, explanation: `${HIT} [${hit.ref}]` },
      { prompt: gold ? "¿Se conoce una cifra fija de oro?" : "¿Qué se identifica en el ejemplo?", objective: second.objective,
        options: ["Lo que respalda el material", "Una cifra inventada"], correctOptionIndex: 0,
        explanation: gold ? `${GOLD} [${gold.ref}]` : `${HIT} [${hit.ref}]` },
    ],
  };
}

function setup(t: TestContext, hasGold = true) {
  t.mock.method(console, "error", () => {});
  const mock = createMockAgents({ delayMs: 0 });
  const store = createMemoryStore([{ topic: "Último golpe (fixture)", level: "beginner" }]);
  const course = store.courses[0]!;
  store.addPlan(course.id, plan, ["ready"]);
  const originalIndex = store.units.map(({ id, position, title, objective }) => ({ id, position, title, objective }));
  const research = found(hasGold ? [HIT, GOLD] : [HIT]);
  const calls: string[] = [];
  const drafts: Parameters<Agents["redactar"]>[0][] = [];
  const reviews: Parameters<Agents["revisar"]>[0][] = [];
  const checkOrder = (step: string, title: string) => {
    const unit = store.units.find(unit => unit.title === title)!;
    assert.ok(unit, title);
    assert.ok(store.units.every(other => other.position >= unit.position || ["ready", "failed"].includes(other.status)));
    if (unit.position >= 3) {
      assert.ok(["ready", "failed"].includes(store.units[1]!.status), "La 2 terminó antes de arrancar la 3–6");
    }
    calls.push(`${step}:${unit.position}`);
  };
  const agents: Agents = { ...mock,
    investigarTemario: async () => { throw new Error("No debe replanear un curso existente"); },
    planear: async () => { throw new Error("No debe cambiar el índice existente"); },
    investigar: async input => {
      checkOrder("research", input.title);
      if (input.title !== second.title) return mock.investigar(input);
      if (input.missingEvidence) throw new NoEvidenceError();
      return research;
    },
    redactar: async input => {
      checkOrder("draft", input.title);
      if (input.title !== second.title) return mock.redactar(input);
      drafts.push(structuredClone(input));
      // Adaptadores y validaciones reales, respuestas del modelo simuladas y sin red.
      return redactarLeccion(input, { model: jsonModel(draftOutput(lessonFor(input), input.sources)) });
    },
    revisar: async input => {
      checkOrder("review", input.title);
      if (input.title !== second.title) return mock.revisar(input);
      reviews.push(structuredClone(input));
      const decision = !input.compact && !input.mergeWith ? (hasGold ? accessoryRejection : missingEssential)
        : input.lesson.lessonMarkdown.includes(GOLD) ? approval : missingEssential;
      return revisarLeccion(input, { model: jsonModel(decision) });
    },
  };
  return { store, course, mock, research, agents, calls, drafts, reviews, originalIndex };
}

async function finish(store: ReturnType<typeof createMemoryStore>, agents: Agents) {
  const server = startServer(store, agents, { retryDelayMs: () => 0 });
  await until(() => store.finished);
  await new Promise<void>(resolve => setImmediate(resolve));
  return server;
}

for (const repeated of [false, true]) {
test(`seis lecciones: rescata la 2 tras rechazo accesorio y búsqueda ${repeated ? "repetida" : "vacía"}; continúa hasta la 6`, async t => {
  const { store, course, research, agents, calls, drafts, reviews, originalIndex } = setup(t);
  const first = structuredClone(store.units[0]);
  const { jobs } = await finish(store, { ...agents, investigar: async input => {
    if (repeated && input.title === second.title && input.missingEvidence) {
      calls.push("research:2");
      return structuredClone(research);
    }
    return agents.investigar(input);
  } });
  assert.equal(course.status, "ready");
  assert.equal(course.lessonCount, 6);
  assert.equal(course.error, null);
  assert.deepEqual(store.units[0], first, "No regenera ni modifica la primera aprobada");
  assert.deepEqual(store.units.map(({ id, position, title, objective }) => ({ id, position, title, objective })), originalIndex);
  assert.ok(store.units.every(unit => unit.status === "ready"));
  assert.deepEqual(drafts.map(input => input.compact), [false, true]);
  assert.deepEqual(drafts[1]!.sources, research.sources, "La búsqueda vacía conserva todos los fragmentos y refs");
  assert.deepEqual(drafts[1]!.review, accessoryRejection, "Conserva las observaciones para corregir");
  assert.deepEqual(drafts[1]!.previousLesson, reviews[0]!.lesson);
  assert.ok(reviews[1]!.lesson.lessonMarkdown.includes(GOLD), "La compacta no elimina la explicación esencial");
  assert.ok(reviews[1]!.lesson.exampleMarkdown.length > 0 && reviews[1]!.lesson.exercise.solution.length > 0);
  assert.equal(reviews[1]!.lesson.questions.length, 2);
  assert.equal(store.units[1]!.round, 1);
  assert.ok(drafts.every(input => !input.mergeWith), "No necesita fusionar después de aprobar la compacta");
  assert.deepEqual(calls.filter(call => call.endsWith(":2")), ["research:2", "draft:2", "review:2", "research:2", "draft:2", "review:2"]);
  assert.deepEqual(store.saved.map(save => save.unitId), originalIndex.slice(1).map(unit => unit.id));
  assert.deepEqual(jobs.filter(job => job.type === "unit").map(job => job.unitId), originalIndex.slice(1).map(unit => unit.id));
});

}

test("seis lecciones: falta oro esencial incluso con tres fuentes nuevas en la fusión; cierra parcial sin publicar la 2", async t => {
  const { store, course, agents, calls, drafts, originalIndex } = setup(t, false);
  let mergedSearches = 0;
  let mergedReviews = 0;
  const { jobs } = await finish(store, { ...agents,
    investigar: async input => {
      // La fusión busca la tercera lección como trabajo de la segunda; no la arranca aparte.
      if (input.title === plan.units[2]!.title && store.units[1]!.status === "generating") {
        mergedSearches += 1;
        assert.equal(store.units[1]!.status, "generating");
        assert.equal(store.units[2]!.status, "queued");
        return found([plan.units[2]!.objective, "Otro fragmento accesorio.", "Un ejemplo adicional sin datos de oro."]);
      }
      return agents.investigar(input);
    },
    revisar: async input => { if (input.mergeWith) mergedReviews += 1; return agents.revisar(input); },
  });
  assert.equal(course.status, "partial");
  assert.equal(course.lessonCount, 6);
  assert.deepEqual(store.units.map(unit => unit.status), ["ready", "failed", "ready", "ready", "ready", "ready"]);
  assert.equal(store.units[1]!.content, undefined);
  assert.equal(store.saved.length, 4);
  assert.equal(mergedSearches, 1);
  assert.equal(mergedReviews, 1);
  assert.deepEqual(drafts.map(input => input.compact), [false, true, false]);
  assert.equal(drafts[2]!.sources.length, 4, "Una fuente anterior y tres nuevas no garantizan evidencia esencial");
  assert.equal(drafts[2]!.previousLesson, undefined);
  assert.match(course.error!, /Falta evidencia indispensable/);
  assert.ok(course.error!.includes(ESSENTIAL));
  assert.ok(course.error!.includes(second.objective));
  assert.ok(store.events.some(event => event.step === "error" && event.message.includes(ESSENTIAL)));
  assert.ok(calls.includes("draft:3") && calls.includes("review:6"));
  assert.deepEqual(jobs.filter(job => job.type === "unit").map(job => job.unitId), originalIndex.slice(1).map(unit => unit.id));
});

test("un checkpoint anterior tras la búsqueda vacía retoma la única corrección compacta, sin repetir búsquedas", async t => {
  const { store, course, agents, research, drafts } = setup(t);
  const unitId = store.units[1]!.id;
  const previousLesson = lessonFor({ topic: course.topic, ...second, sources: research.sources });
  const legacy: LessonState = { ...initialState, phase: "write", round: 1, corrections: 1,
    next: "draft", research, lesson: previousLesson, review: accessoryRejection };
  store.drafts.set(unitId, legacy);
  const parsed = parseState(legacy);
  assert.equal(parsed.phase, "compact");
  assert.equal(parsed.next, "draft");
  assert.equal(parsed.corrections, 1);
  await finish(store, { ...agents, investigar: async input => {
    assert.notEqual(input.title, second.title, "No repite la búsqueda ya guardada");
    return agents.investigar(input);
  } });
  assert.equal(course.status, "ready");
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0]!.compact, true);
  assert.deepEqual(drafts[0]!.review, accessoryRejection);
  assert.equal(store.units[1]!.round, 1);
});

test("un reinicio y un 429 durante el rescate compacto no repiten la búsqueda ni gastan otra corrección", async t => {
  const { store, course, agents, drafts } = setup(t);
  const unitId = store.units[1]!.id;
  let interrupted = false;
  let failOnce = true;
  let searches = 0;
  const resilient: Agents = { ...agents,
    investigar: async input => { if (input.title === second.title) searches += 1; return agents.investigar(input); },
    redactar: async input => {
      if (input.title === second.title && input.compact && failOnce) {
        failOnce = false;
        const state = parseState(store.drafts.get(unitId));
        assert.equal(state.next, "draft");
        assert.equal(state.corrections, 1);
        assert.deepEqual(state.review, accessoryRejection);
        throw Object.assign(new Error("429 simulado"), { statusCode: 429 });
      }
      return agents.redactar(input);
    },
  };
  const server = startServer(store, resilient, { retryDelayMs: () => 0, override: ({ units }) => ({
    units: { ...units, saveDraft: async (id, state, round) => {
      await units.saveDraft(id, state, round);
      if (id === unitId && parseState(state).phase === "compact" && parseState(state).next === "draft") {
        interrupted = true;
        server.stop();
        return new Promise<never>(() => {});
      }
    } },
  }) });
  await until(() => interrupted || store.finished);
  assert.ok(interrupted);
  await finish(store, resilient);
  assert.equal(course.status, "ready");
  assert.equal(searches, 2, "La investigación inicial y la búsqueda vacía se ejecutan una vez");
  assert.deepEqual(drafts.map(input => input.compact), [false, true]);
  assert.equal(store.units[1]!.round, 1);
});

for (const citations of [false, true]) {
  test(`un rechazo persistente por ${citations ? "citas inválidas" : "contenido"} registra el motivo concreto`, async t => {
    const { store, course, agents } = setup(t);
    const issue = "El quiz tiene dos respuestas correctas.";
    let drafting = 0;
    let reviewing = 0;
    await finish(store, { ...agents,
      investigar: async input => input.title === plan.units[2]!.title && store.units[1]!.status === "generating"
        ? found([plan.units[2]!.objective]) : agents.investigar(input),
      redactar: async input => {
        if (input.title === second.title) drafting += 1;
        if (!citations || input.title !== second.title) return agents.redactar(input);
        const invalid = lessonFor(input);
        invalid.exercise.solution += " [S9]";
        return redactarLeccion(input, { model: jsonModel(draftOutput(invalid, input.sources)) });
      },
      revisar: async input => {
        if (input.title !== second.title) return agents.revisar(input);
        reviewing += 1;
        return revisarLeccion(input, { model: jsonModel(reject(issue, null, "quiz")) });
      },
    });
    assert.equal(course.status, "partial");
    assert.equal(store.units[1]!.content, undefined);
    assert.equal(drafting, 3, "Borrador, única corrección y única fusión");
    assert.equal(reviewing, citations ? 0 : 3, "Las citas inválidas se detectan antes del modelo Revisor");
    assert.match(course.error!, citations ? /Citas inválidas:.*S9/ : /Rechazo editorial:.*dos respuestas correctas/);
    assert.doesNotMatch(course.error!, /No encontramos fuentes suficientes|Falta evidencia indispensable/);
    assert.ok(store.events.some(event => event.step === "error" && event.message === store.units[1]!.error));
  });
}
