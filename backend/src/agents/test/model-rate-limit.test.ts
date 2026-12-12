import assert from "node:assert/strict";
import { setImmediate as nextTurn } from "node:timers/promises";
import { test, type TestContext } from "node:test";
import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { AGENT_MODEL, agentSettings, rateLimitedModel } from "../model";
import { gatewayRequestLimiter, ModelRequestLimiter } from "../rate-limit";
import { mockModel } from "./helpers";

const result = () => mockModel([{ type: "text", text: "ok" }]).doGenerate({ prompt: [] });
async function flush() { for (let i = 0; i < 4; i += 1) await nextTurn(); }
function clock(t: TestContext) { t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 }); }

test("generateText atraviesa la FIFO en cada intento, con la cabecera del error real de Gateway", async t => {
  clock(t);
  const previousKey = process.env.AI_GATEWAY_API_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = previousKey;
  });
  process.env.AI_GATEWAY_API_KEY = "credencial-sintética-sin-acceso";
  const limiter = new ModelRequestLimiter();
  const models: string[] = [];
  t.mock.method(gatewayRequestLimiter, "run", (id: string, attempt: (startedAt: number) => Promise<unknown>, signal?: AbortSignal) => {
    models.push(id);
    return limiter.run(id, attempt, signal);
  });
  const starts: number[] = [];
  t.mock.method(globalThis, "fetch", async () => {
    starts.push(Date.now());
    if (starts.length === 1) return new Response(JSON.stringify({ error: { message: "Límite", type: "rate_limit_exceeded" } }), {
      status: 429, headers: { "Content-Type": "application/json", "Retry-After": "90" },
    });
    return Response.json(await result());
  });
  const settings = agentSettings({});
  assert.equal(settings.maxRetries, 0);
  const request = generateText({ ...settings, prompt: "Prueba sin red" });
  await flush();
  assert.deepEqual(starts, [0]);
  t.mock.timers.tick(89_999);
  await flush();
  assert.deepEqual(starts, [0]);
  t.mock.timers.tick(1);
  assert.equal((await request).text, "ok");
  assert.deepEqual(starts, [0, 90_000]);
  assert.deepEqual(models, [AGENT_MODEL]);
});

test("el timeout empieza al enviar, aunque la espera en cola supere 120 segundos", async t => {
  clock(t);
  const limiter = new ModelRequestLimiter();
  const signals: AbortSignal[] = [];
  const model = rateLimitedModel(new MockLanguageModelV4({ modelId: AGENT_MODEL, doGenerate: async params => {
    assert.ok(params.abortSignal);
    signals.push(params.abortSignal);
    params.abortSignal.throwIfAborted();
    return result();
  } }), limiter);
  const calls = Array.from({ length: 16 }, () => generateText({ ...agentSettings({ model }), prompt: "prueba" }));
  await flush();
  assert.equal(signals.length, 5);
  for (let i = 0; i < 3; i += 1) { t.mock.timers.tick(60_000); await flush(); }
  await Promise.all(calls);
  assert.equal(signals.length, 16);
  assert.equal(signals.some(signal => signal.aborted), false);
});

test("la petición activa conserva el timeout de 120 s y no lo reintenta", async t => {
  clock(t);
  let calls = 0;
  const model = rateLimitedModel(new MockLanguageModelV4({ doGenerate: async params => {
    calls += 1;
    return new Promise((_, reject) => params.abortSignal!.addEventListener("abort", () => reject(params.abortSignal!.reason), { once: true }));
  } }), new ModelRequestLimiter());
  const request = generateText({ ...agentSettings({ model }), prompt: "prueba" });
  const rejected = assert.rejects(request, { name: "TimeoutError" });
  await flush();
  t.mock.timers.tick(120_000);
  await rejected;
  assert.equal(calls, 1);
});

test("al agotar 429 no hay reintentos ocultos del SDK", async t => {
  clock(t);
  let calls = 0;
  const error = Object.assign(new Error("Límite"), { statusCode: 429, isRetryable: true });
  const model = rateLimitedModel(new MockLanguageModelV4({ doGenerate: async () => { calls += 1; throw error; } }), new ModelRequestLimiter());
  const request = generateText({ ...agentSettings({ model }), prompt: "prueba" });
  const rejected = assert.rejects(request, candidate => candidate === error);
  await flush();
  for (const delay of [2_000, 4_000, 8_000]) { t.mock.timers.tick(delay); await flush(); }
  await rejected;
  assert.equal(calls, 4);
});

test("el abortSignal del workflow cancela la espera sin enviar otra petición", async t => {
  clock(t);
  let calls = 0;
  const model = rateLimitedModel(new MockLanguageModelV4({ doGenerate: async () => { calls += 1; return result(); } }), new ModelRequestLimiter());
  await Promise.all(Array.from({ length: 5 }, () => generateText({ ...agentSettings({ model }), prompt: "prueba" })));
  const controller = new AbortController();
  const cancelled = generateText({ ...agentSettings({ model, abortSignal: controller.signal }), prompt: "cancelar" });
  const rejected = assert.rejects(cancelled, { name: "AbortError" });
  await flush();
  controller.abort();
  await rejected;
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(calls, 5);
});
