import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { test, type TestContext } from "node:test";
import { ModelRequestLimiter } from "../rate-limit";

const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
async function advance(t: TestContext, ms: number) { t.mock.timers.tick(ms); await flush(); }
function clock(t: TestContext) { t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 }); }
const rateError = (headers?: Record<string, string>) => Object.assign(new Error("Límite"), {
  statusCode: 429, isRetryable: true,
  cause: Object.assign(new Error("Respuesta HTTP"), { responseHeaders: headers }),
});

test("12 llamadas FIFO: cinco empiezan juntas, cinco a los 60 s y dos a los 120 s", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const starts: [number, number][] = [];
  const calls = Array.from({ length: 12 }, (_, i) => limiter.run("modelo", async startedAt => {
    assert.equal(startedAt, Date.now());
    starts.push([i, startedAt]);
  }));
  assert.deepEqual(starts, Array.from({ length: 5 }, (_, i) => [i, 0]));
  await advance(t, 59_999);
  assert.equal(starts.length, 5);
  await advance(t, 1);
  assert.deepEqual(starts.slice(5), Array.from({ length: 5 }, (_, i) => [i + 5, 60_000]));
  await advance(t, 60_000);
  await Promise.all(calls);
  assert.deepEqual(starts.slice(10), [[10, 120_000], [11, 120_000]]);
});

test("usa cada cupo al liberarse, sin esperar un lote ni la finalización de otras llamadas", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  let finish!: () => void;
  const slow = limiter.run("modelo", () => new Promise<void>(resolve => { finish = resolve; }));
  const calls: Promise<unknown>[] = [slow];
  for (let i = 0; i < 4; i += 1) {
    await advance(t, 10_000);
    calls.push(limiter.run("modelo", async () => {}));
  }
  const starts: number[] = [];
  calls.push(limiter.run("modelo", async () => { starts.push(Date.now()); }));
  calls.push(limiter.run("modelo", async () => { starts.push(Date.now()); }));
  await advance(t, 19_999);
  assert.deepEqual(starts, []);
  await advance(t, 1);
  assert.deepEqual(starts, [60_000]);
  await advance(t, 10_000);
  assert.deepEqual(starts, [60_000, 70_000]);
  finish();
  await Promise.all(calls);
});

test("dos cursos comparten el límite y otro modelo tiene su propia cuota", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const starts: string[] = [];
  const call = (course: string, model = "modelo") => limiter.run(model, async () => { starts.push(course); });
  const calls = [call("A1"), call("B1"), call("A2"), call("B2"), call("A3"), call("B3")];
  calls.push(call("otro", "otro-modelo"));
  assert.deepEqual(starts, ["A1", "B1", "A2", "B2", "A3", "otro"]);
  await advance(t, 60_000);
  await Promise.all(calls);
  assert.equal(starts.at(-1), "B3");
});

test("429 con Retry-After mayor de 60 s pausa el modelo y reintenta al final de la FIFO", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const starts: [string, number][] = [];
  let tries = 0;
  const retried = limiter.run("modelo", async () => {
    starts.push(["A", Date.now()]);
    if (++tries === 1) throw rateError({ "Retry-After": "90" });
  });
  await flush();
  const calls = Array.from({ length: 5 }, (_, i) => limiter.run("modelo", async () => { starts.push([`B${i}`, Date.now()]); }));
  const other = limiter.run("otro", async () => { starts.push(["otro", Date.now()]); });
  await advance(t, 89_999);
  assert.deepEqual(starts, [["A", 0], ["otro", 0]]);
  await advance(t, 1);
  assert.deepEqual(starts.slice(2), [["A", 90_000], ["B0", 90_000], ["B1", 90_000], ["B2", 90_000], ["B3", 90_000]]);
  await advance(t, 60_000);
  await Promise.all([retried, other, ...calls]);
  assert.deepEqual(starts.at(-1), ["B4", 150_000]);
});

test("Retry-After acepta HTTP-date y un 429 no se salta llamadas que ya estaban esperando", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  let fail!: (error: Error) => void;
  const starts: [string, number][] = [];
  let tries = 0;
  const retried = limiter.run("modelo", async () => {
    starts.push(["A", Date.now()]);
    if (++tries === 1) await new Promise<void>((_, reject) => { fail = reject; });
  });
  const calls = Array.from({ length: 5 }, (_, i) => limiter.run("modelo", async () => { starts.push([`B${i}`, Date.now()]); }));
  fail(rateError({ "retry-after": new Date(90_000).toUTCString() }));
  await flush();
  await advance(t, 89_999);
  assert.equal(starts.length, 5);
  await advance(t, 1);
  await Promise.all([retried, ...calls]);
  assert.deepEqual(starts.slice(5), [["B4", 90_000], ["A", 90_000]]);
});

for (const [label, headers] of [
  ["sin Retry-After", undefined],
  ["con Retry-After inválido", { "Retry-After": "inválido" }],
] as const) test(`${label} aplica backoff acotado y propaga el error final sin ocultarlo`, async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const starts: number[] = [];
  const error = rateError(headers);
  const failure = limiter.run("modelo", async () => { starts.push(Date.now()); throw error; });
  const rejected = assert.rejects(failure, candidate => candidate === error);
  await flush();
  for (const delay of [2_000, 4_000, 8_000]) await advance(t, delay);
  await rejected;
  assert.deepEqual(starts, [0, 2_000, 6_000, 14_000]);
  // El último fallo también pausa a los demás cursos (16 s de backoff).
  const next = limiter.run("modelo", async () => Date.now());
  await advance(t, 16_000);
  assert.equal(await next, 30_000);
});

test("cada reintento cuenta: el sexto intento debe esperar la ventana", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  await Promise.all(Array.from({ length: 4 }, () => limiter.run("modelo", async () => {})));
  const starts: number[] = [];
  const retried = limiter.run("modelo", async () => {
    starts.push(Date.now());
    if (starts.length === 1) throw rateError({ "retry-after": "1" });
  });
  await flush();
  await advance(t, 59_999);
  assert.deepEqual(starts, [0]);
  await advance(t, 1);
  await retried;
  assert.deepEqual(starts, [0, 60_000]);
});

test("cancelar una llamada en espera no consume cuota ni bloquea la siguiente", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  await Promise.all(Array.from({ length: 5 }, () => limiter.run("modelo", async () => {})));
  const controller = new AbortController();
  let called = false;
  const cancelled = limiter.run("modelo", async () => { called = true; }, controller.signal);
  const rejected = assert.rejects(cancelled, { name: "AbortError" });
  controller.abort();
  await rejected;
  const next = limiter.run("modelo", async () => Date.now());
  await advance(t, 60_000);
  assert.equal(await next, 60_000);
  assert.equal(called, false);
});

test("los errores transitorios conservan un reintento y los permanentes fallan de inmediato", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  let attempts = 0;
  const error = Object.assign(new Error("Servidor"), { isRetryable: true, statusCode: 503 });
  const result = limiter.run("modelo", async () => { attempts += 1; throw error; });
  const rejected = assert.rejects(result, candidate => candidate === error);
  await flush();
  await advance(t, 2_000);
  await rejected;
  assert.equal(attempts, 2);
  attempts = 0;
  await assert.rejects(limiter.run("modelo", async () => { attempts += 1; throw new Error("inválido"); }));
  assert.equal(attempts, 1);
});

test("conserva el contexto de cada curso cuando un timer libera cupos", async t => {
  clock(t);
  const context = new AsyncLocalStorage<string>();
  const limiter = new ModelRequestLimiter();
  await Promise.all(Array.from({ length: 5 }, () => limiter.run("modelo", async () => {})));
  const seen: (string | undefined)[] = [];
  const calls = ["curso A", "curso B"].map(course => context.run(course, () => limiter.run("modelo", async () => {
    seen.push(context.getStore());
  })));
  await advance(t, 60_000);
  await Promise.all(calls);
  assert.deepEqual(seen, ["curso A", "curso B"]);
});

test("un 503 espera su backoff fuera de la FIFO y deja iniciar otra llamada lista", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const starts: [string, number][] = [];
  let tries = 0;
  const retried = limiter.run("modelo", async () => {
    starts.push(["A", Date.now()]);
    if (++tries === 1) throw Object.assign(new Error("503"), { statusCode: 503, isRetryable: true });
  });
  await flush();
  await limiter.run("modelo", async () => { starts.push(["B", Date.now()]); });
  assert.deepEqual(starts, [["A", 0], ["B", 0]]);
  await advance(t, 2_000);
  await retried;
  assert.deepEqual(starts.at(-1), ["A", 2_000]);
});
