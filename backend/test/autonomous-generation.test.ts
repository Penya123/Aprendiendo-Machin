import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { Plan, Review, UnitStatus } from "@deskathon/contracts";
import { NoEvidenceError } from "../src/agents";
import { finalStatus } from "../src/db/repositories/courses";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import type { WorkflowDeps } from "../src/workflows/process-job";
import { startServer, until } from "./helpers/course-workflow";
import { createMemoryStore, type MemoryStore } from "./helpers/memory-store";

const READ = { title: "Leer un valor con *p", objective: "Leer el valor apuntado con *p." };
const WRITE = { title: "Modificar un valor con *p", objective: "Modificar el valor apuntado con *p." };
const ARRAYS = { title: "Recorrer arreglos", objective: "Recorrer un arreglo con un puntero." };
const plan: Plan = { title: "Punteros", summary: "Curso de prueba", units: [READ, WRITE, ARRAYS] };

const approval: Review = { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
const rejection = (missingEvidence: string | null = null): Review => ({
  approved: false, needsMoreEvidence: missingEvidence !== null, missingEvidence,
  corrections: [{ target: "lesson", excerpt: "frase sin respaldo", issue: "Sin respaldo", suggestion: "Quitarla" }],
});
const tooManyRequests = () => Object.assign(new Error("429"), { statusCode: 429, isRetryable: true });

function setup(t: TestContext, statuses: UnitStatus[] = []) {
  t.mock.method(console, "error", () => {});
  const store = createMemoryStore([{ topic: "Punteros en C", level: "beginner" }]);
  const course = store.courses[0]!;
  store.addPlan(course.id, plan, statuses);
  return { store, course, mock: createMockAgents({ delayMs: 0 }) };
}

/** Registra cada llamada y comprueba que toda lección anterior ya esté guardada como ready. */
function watched(store: MemoryStore, agents: Agents) {
  const calls: { step: string; title: string }[] = [];
  const watch = <I extends { title: string }, O>(step: string, agent: (input: I) => Promise<O>) => (input: I) => {
    // En la fusión la primera búsqueda lleva el título de la siguiente; la lección en curso es la anterior.
    const current = store.units.find((unit) => unit.status === "generating")!;
    assert.ok(store.units.every((unit) => unit.position >= current.position || unit.status === "ready"),
      `${step} de la lección ${current.position} empezó antes de aprobar la anterior`);
    calls.push({ step, title: input.title });
    return agent(input);
  };
  return { calls, agents: { ...agents, investigar: watch("research", agents.investigar),
    redactar: watch("draft", agents.redactar), revisar: watch("review", agents.revisar) } };
}

async function finish(store: MemoryStore, agents: Agents, override?: (deps: WorkflowDeps) => Partial<WorkflowDeps>) {
  const server = startServer(store, agents, { retryDelayMs: () => 0, override });
  await until(() => store.finished);
  await sleep(5); // eventos y trabajos que llegaran tarde
  return server;
}

test("ante un 429 repite solo el paso pendiente, en orden y sin gastar correcciones", async (t) => {
  const { store, course, mock } = setup(t);
  const failures = { research: 2, draft: 3, review: 4 }; // ninguno agota las 5 entregas sin avanzar
  const flaky = <I extends { title: string }, O>(step: keyof typeof failures, agent: (input: I) => Promise<O>) => async (input: I) => {
    if (input.title === READ.title && failures[step]-- > 0) throw tooManyRequests();
    return agent(input);
  };
  const { calls, agents } = watched(store, { ...mock, investigar: flaky("research", mock.investigar),
    redactar: flaky("draft", mock.redactar), revisar: flaky("review", mock.revisar) });
  await finish(store, agents);
  assert.equal(course.status, "ready");
  const steps = calls.filter((call) => call.title === READ.title).map((call) => call.step);
  assert.deepEqual(steps, [...Array(3).fill("research"), ...Array(4).fill("draft"), ...Array(5).fill("review")]);
  assert.equal(store.units[0]!.round, 0, "Un fallo técnico no es una corrección");
});

test("si falla justo después de guardar, el reintento encola la siguiente sin regenerar la aprobada", async (t) => {
  const { store, course, mock } = setup(t);
  const { calls, agents } = watched(store, mock);
  let failed = 0;
  const { jobs } = await finish(store, agents, ({ queue }) => ({ queue: { enqueue: async (job) => {
    if (job.type === "unit" && job.unitId === store.units[1]!.id && failed < 2) {
      failed += 1;
      throw new Error("cola caída");
    }
    return queue.enqueue(job);
  } } }));
  assert.equal(failed, 2);
  assert.equal(course.status, "ready");
  for (const { title } of plan.units) {
    assert.deepEqual(calls.filter((call) => call.title === title).map((call) => call.step), ["research", "draft", "review"]);
  }
  assert.equal(jobs.filter((job) => job.type === "unit" && job.unitId === store.units[1]!.id).length, 1, "Sin trabajos duplicados");
  assert.equal(store.saved.length, 3);
});

test("reiniciar el servidor tras cualquier escritura retoma el curso sin repetir trabajo guardado", async (t) => {
  let interrupted = 0;
  for (let writes = 1; ; writes += 1) {
    const { store, course, mock } = setup(t);
    // La primera lección necesita una corrección: hay borrador y revisión que conservar.
    let reviews = 0;
    const { calls, agents } = watched(store, { ...mock, revisar: async (input) =>
      (input.title === READ.title && reviews++ === 0 ? rejection() : approval) });
    let left = writes;
    let died = false;
    const server = startServer(store, agents, { retryDelayMs: () => 0, override: ({ units, queue, courses }) => {
      // La escritura llega a guardarse; el proceso muere antes de ver la respuesta.
      const fatal = <A extends unknown[], R>(write: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
        const result = await write(...args);
        left -= 1;
        if (left > 0) return result;
        died = true;
        server.stop();
        return new Promise<never>(() => {});
      };
      return {
        units: { ...units, markGenerating: fatal(units.markGenerating), saveDraft: fatal(units.saveDraft), publish: fatal(units.publish) },
        courses: { ...courses, settle: fatal(courses.settle) },
        queue: { enqueue: fatal(queue.enqueue) },
      };
    } });
    await until(() => died || store.finished);
    if (!died) break; // ya no quedan escrituras que interrumpir
    interrupted += 1;
    await finish(store, agents);
    assert.equal(course.status, "ready", `Interrumpido tras la escritura ${writes}`);
    assert.deepEqual(store.units.map((unit) => unit.round), [1, 0, 0]);
    assert.equal(store.saved.length, 3, "Cada lección se publica una vez");
    for (const { title } of plan.units) {
      const drafts = calls.filter((call) => call.step === "draft" && call.title === title).length;
      assert.equal(drafts, title === READ.title ? 2 : 1, `El borrador guardado se reutiliza (escritura ${writes})`);
    }
  }
  assert.ok(interrupted > 15, `Se probaron ${interrupted} puntos de interrupción`);
});

test("la única corrección compacta si hay evidencia y conserva las observaciones", async (t) => {
  const { store, course, mock } = setup(t);
  const searches: (string | null | undefined)[] = [];
  const reviewed: { compact?: boolean; excerpt?: string | null }[] = [];
  await finish(store, {
    ...mock,
    investigar: async (input) => {
      if (input.title === READ.title) searches.push(input.missingEvidence);
      return mock.investigar(input);
    },
    redactar: async (input) => {
      if (input.title === READ.title && input.review) assert.equal(input.review.corrections[0]!.excerpt, "frase sin respaldo");
      return mock.redactar(input);
    },
    revisar: async (input) => {
      if (input.title !== READ.title) return approval;
      reviewed.push({ compact: input.compact });
      return input.compact ? approval : rejection();
    },
  });
  assert.deepEqual(reviewed, [{ compact: false }, { compact: true }]);
  // Compactar quita lo que no tiene respaldo: no vuelve a buscar.
  assert.deepEqual(searches, [undefined]);
  assert.equal(course.status, "ready");
  assert.equal(course.lessonCount, 3);
  assert.ok(store.events.some((event) => event.message.startsWith("Simplificando la lección 1")));
});

test("tras dos rechazos fusiona una vez: un total menos y ambos objetivos", async (t) => {
  const { store, course, mock } = setup(t);
  const [first, second, third] = store.units.map((unit) => unit.id);
  const { agents } = watched(store, { ...mock, revisar: async (input) =>
    (input.title === READ.title && !input.mergeWith ? rejection("Cómo leer con *p") : approval) });
  const searches: string[] = [];
  let merged: unknown;
  const { jobs } = await finish(store, { ...agents,
    investigar: async (input) => { searches.push(input.title); return agents.investigar(input); },
    redactar: async (input) => { if (input.mergeWith) merged = input.mergeWith; return agents.redactar(input); },
  });
  assert.deepEqual(merged, WRITE, "El Diseñador recibe título y objetivo de la siguiente");
  assert.ok(searches.includes(WRITE.title), "Investiga también el segundo objetivo");
  assert.equal(course.status, "ready", "Los objetivos del plan siguen cubiertos");
  assert.equal(course.lessonCount, 2);
  assert.deepEqual(store.units.map(({ id, position, status }) => ({ id, position, status })), [
    { id: first, position: 1, status: "ready" }, { id: third, position: 2, status: "ready" },
  ]);
  assert.deepEqual(store.units[0]!.objectives, [READ.objective, WRITE.objective]);
  assert.equal(store.units[0]!.title, "Leer un valor con *p · Modificar un valor con *p");
  assert.equal(store.units[0]!.objective, "Leer el valor apuntado con *p y modificar el valor apuntado con *p.");
  assert.equal(jobs.some((job) => job.type === "unit" && job.unitId === second), false, "La absorbida nunca tuvo trabajo");
});

test("un reinicio a media fusión la retoma sin volver a empezar la lección", async (t) => {
  const { store, course, mock } = setup(t);
  const agents: Agents = { ...mock, revisar: async (input) =>
    (input.title === READ.title && !input.mergeWith ? rejection() : approval) };
  const server = startServer(store, { ...agents, revisar: async (input) => {
    if (input.mergeWith) { server.stop(); return new Promise<never>(() => {}); }
    return agents.revisar(input);
  } }, { retryDelayMs: () => 0 });
  await until(() => store.events.some((event) => event.message.startsWith("Combinando")));
  await sleep(20);
  let drafts = 0;
  await finish(store, { ...agents, redactar: async (input) => {
    if (input.title === READ.title) drafts += 1;
    return mock.redactar(input);
  } });
  assert.equal(drafts, 0, "El borrador combinado ya estaba guardado");
  assert.equal(course.status, "ready");
  assert.equal(course.lessonCount, 2);
});

test("sin evidencia falla cada unidad e intenta las posteriores", async (t) => {
  const { store, course, mock } = setup(t);
  const titles = new Set<string>();
  const { agents } = watched(store, { ...mock,
    investigar: async (input) => {
      titles.add(input.title);
      if (input.title === READ.title) return mock.investigar(input);
      throw new NoEvidenceError();
    },
    redactar: async (input) => { assert.equal(input.title, READ.title, "Sin fuentes no se redacta"); return mock.redactar(input); },
  });
  const { jobs } = await finish(store, agents);
  assert.equal(course.status, "partial", "La lección 1 se conserva");
  assert.deepEqual(store.units.map((unit) => unit.status), ["ready", "failed", "failed"]);
  assert.ok(course.error!.includes(WRITE.objective));
  assert.ok(store.units[1]!.error!.includes(WRITE.objective));
  assert.ok(store.events.some((event) => event.step === "error" && event.message.includes(WRITE.objective)));
  assert.equal(jobs.some((job) => job.type === "unit" && job.unitId === store.units[2]!.id), true);
  assert.ok(titles.has(ARRAYS.title), "Antes de rendirse intentó fusionar con la siguiente");
});

test("la última lección no tiene con quién fusionarse: agota sus intentos y cierra", async (t) => {
  const { store, course, mock } = setup(t);
  let reviews = 0;
  await finish(store, { ...mock, revisar: async (input) => {
    if (input.title !== ARRAYS.title) return approval;
    reviews += 1;
    assert.equal(input.mergeWith ?? null, null);
    return rejection();
  } });
  assert.equal(reviews, 2, "Borrador inicial y una corrección");
  assert.deepEqual(store.units.map((unit) => unit.status), ["ready", "ready", "failed"]);
  assert.equal(course.status, "partial");
});

test("una fusión rechazada tampoco deja estados colgados ni altera el índice", async (t) => {
  const { store, course, mock } = setup(t);
  let reviews = 0;
  let mergedDrafts = 0;
  await finish(store, { ...mock,
    redactar: async input => {
      if (input.mergeWith) {
        mergedDrafts += 1;
        assert.equal(input.previousLesson, undefined, "Descarta el borrador rechazado");
        assert.equal(input.review, undefined);
      }
      return mock.redactar(input);
    },
    revisar: async () => { reviews += 1; return rejection(); },
  });
  assert.equal(reviews, 8, "Cada unidad tiene dos revisiones y las dos primeras intentan fusión");
  assert.equal(mergedDrafts, 2);
  assert.equal(course.status, "failed");
  assert.equal(course.lessonCount, 3);
  assert.deepEqual(store.units.map((unit) => unit.status), ["failed", "failed", "failed"]);
});

test("retoma una lección rechazada de un curso anterior sin tocar las aprobadas", async (t) => {
  const { store, course, mock } = setup(t, ["ready", "needs_review", "ready"]);
  course.status = "generating"; // como lo deja reopen_rejected_courses
  const { calls, agents } = watched(store, mock);
  await finish(store, agents);
  assert.equal(course.status, "ready");
  assert.deepEqual([...new Set(calls.map((call) => call.title))], [WRITE.title]);
});

test("un curso solo está completo si las aprobadas cubren todos los objetivos", () => {
  const unit = (status: UnitStatus, ...objectives: string[]) => ({ status, objectives });
  assert.equal(finalStatus([unit("ready", "a", "b"), unit("ready", "c")], ["a", "b", "c"]), "ready");
  assert.equal(finalStatus([unit("ready", "a"), unit("ready", "c")], ["a", "b", "c"]), "partial");
  assert.equal(finalStatus([unit("ready", "a"), unit("failed", "b")], ["a", "b"]), "partial");
  assert.equal(finalStatus([unit("ready", "a"), unit("needs_review", "b")], ["a", "b"]), null);
  assert.equal(finalStatus([unit("failed", "a")], ["a"]), "failed");
});

test("429 en la segunda revisión y timeout de fusión retoman ese paso sin otra corrección ni otra fusión", async t => {
  const { store, course, mock } = setup(t, ["ready", "queued", "queued"]);
  const [approvedId, currentId, followingId] = store.units.map(unit => unit.id);
  let regularReviews = 0;
  let mergeReviews = 0;
  let mergedDrafts = 0;
  const { jobs } = await finish(store, { ...mock,
    redactar: async input => {
      if (input.mergeWith) {
        assert.equal(regularReviews, 3, "Dos rechazos y un 429 intermedio");
        assert.equal(input.previousLesson, undefined);
        mergedDrafts += 1;
      }
      return mock.redactar(input);
    },
    revisar: async input => {
      if (input.title === ARRAYS.title) return approval;
      if (!input.mergeWith) {
        regularReviews += 1;
        if (regularReviews === 2) throw tooManyRequests();
        return rejection();
      }
      mergeReviews += 1;
      const checkpoint = store.drafts.get(currentId!) as { corrections: number; next: string };
      assert.equal(checkpoint.corrections, 2);
      assert.equal(checkpoint.next, "review");
      if (mergeReviews === 1) throw new DOMException("Timeout simulado", "TimeoutError");
      return rejection();
    },
  });
  assert.equal(regularReviews, 3);
  assert.equal(mergeReviews, 2);
  assert.equal(mergedDrafts, 1);
  assert.equal(course.status, "partial");
  assert.ok(course.error!.includes(WRITE.objective));
  assert.deepEqual(store.units.map(unit => [unit.id, unit.status]), [
    [approvedId, "ready"], [currentId, "failed"], [followingId, "ready"],
  ]);
  assert.ok(jobs.every(job => job.type === "plan" || (job.type === "unit" && [currentId, followingId].includes(job.unitId))));
});

test("reiniciar después de cada escritura de la fusión conserva borradores, dos rechazos e índice", async t => {
  let interrupted = 0;
  for (let writes = 1; ; writes += 1) {
    const { store, course, mock } = setup(t);
    const [first, , third] = store.units.map(unit => unit.id);
    let regularReviews = 0;
    let mergedDrafts = 0;
    const agents: Agents = { ...mock,
      redactar: async input => { if (input.mergeWith) mergedDrafts += 1; return mock.redactar(input); },
      revisar: async input => {
        if (input.title === READ.title && !input.mergeWith) { regularReviews += 1; return rejection(); }
        return approval;
      },
    };
    let left = writes;
    let died = false;
    const server = startServer(store, agents, { retryDelayMs: () => 0, override: ({ units, courses, queue }) => {
      const fatal = <A extends unknown[], R>(write: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
        const result = await write(...args);
        if (--left > 0) return result;
        died = true;
        server.stop();
        return new Promise<never>(() => {});
      };
      return { units: { ...units, saveDraft: fatal(units.saveDraft), publish: fatal(units.publish) },
        courses: { ...courses, settle: fatal(courses.settle) }, queue: { enqueue: fatal(queue.enqueue) } };
    } });
    await until(() => died || store.finished);
    if (died) { interrupted += 1; await finish(store, agents); }
    assert.equal(regularReviews, 2);
    assert.equal(mergedDrafts, 1);
    assert.equal(course.status, "ready");
    assert.equal(course.lessonCount, 2);
    assert.deepEqual(store.units.map(unit => [unit.id, unit.position]), [[first, 1], [third, 2]]);
    assert.equal(store.saved.length, 2);
    if (!died) break;
  }
  assert.ok(interrupted > 10);
});
