import assert from "node:assert/strict";
import { setImmediate as nextTurn } from "node:timers/promises";
import test from "node:test";
import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { agentSettings, rateLimitedModel, AGENT_MODEL } from "../src/agents/model";
import { ModelRequestLimiter } from "../src/agents/rate-limit";
import { mockModel } from "../src/agents/test/helpers";
import { createMockAgents, type Agents } from "../src/workflows/agents";
import { runConcurrentCourses } from "./helpers/course-workflow";

// Medición completamente SIMULADA: modelo de 1 s, persistencia sin latencia y cuota real de 5/60 s.
// Se mide por separado requested->admitted (FIFO) y admitted->response (modelo simulado).
for (const occupiedSlots of [0, 1]) for (const reuse of [true, false]) {
  test(`latencia simulada: reuse=${reuse}, cupos ocupados=${occupiedSlots}`, async t => {
    const mock = createMockAgents({ delayMs: 0 });
    const research = await mock.investigarTemario({ topic: "Punteros" });
    const plan = { title: "Punteros", summary: "Una habilidad", units: [
      { title: "Direcciones", objective: "Obtener la dirección de una variable." },
    ] };
    const draft = await mock.redactar({ topic: "Punteros", ...plan.units[0]!, sources: research.sources });
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
    const limiter = new ModelRequestLimiter();
    for (let i = 0; i < occupiedSlots; i += 1) await limiter.run(AGENT_MODEL, async () => {});
    const measures: { step: string; requested: number; admitted: number; responded: number }[] = [];
    const model = rateLimitedModel(new MockLanguageModelV4({ modelId: AGENT_MODEL, doGenerate: async params => {
      const message = params.prompt.find(message => message.role === "user");
      assert.ok(message?.role === "user");
      const text = message.content.find(part => part.type === "text");
      assert.ok(text?.type === "text");
      const measurement = measures.find(entry => entry.step === text.text)!;
      measurement.admitted = Date.now();
      await new Promise(resolve => setTimeout(resolve, 1_000));
      measurement.responded = Date.now();
      return mockModel([{ type: "text", text: "ok" }]).doGenerate({ prompt: [] });
    } }), limiter);
    const call = async (step: string) => {
      measures.push({ step, requested: Date.now(), admitted: -1, responded: -1 });
      await generateText({ ...agentSettings({ model }), prompt: step });
    };
    const agents: Agents = { ...mock,
      investigarTemario: async () => { await call("outline-research"); return research; },
      planear: async () => {
        await call("plan");
        return { ...plan, firstLessonEvidence: reuse ? { objective: plan.units[0]!.objective,
          coversObjective: true, fragments: [{ sourceRef: research.sources[0]!.ref, excerptIndex: 0 }] } : null };
      },
      investigar: async () => { await call("research"); return research; },
      redactar: async () => { await call("draft"); return draft; },
      revisar: async () => { await call("review"); return {
        approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [],
      }; },
    };
    let finished = false;
    const run = runConcurrentCourses(agents, [{ topic: "Punteros", level: "beginner" }]);
    void run.then(() => { finished = true; });
    async function flush() { for (let i = 0; i < 12; i += 1) await nextTurn(); }
    await flush();
    for (let second = 0; second < 70 && !finished; second += 1) {
      t.mock.timers.tick(1_000);
      await flush();
    }
    assert.ok(finished);
    const result = await run;
    const fifoMs = measures.reduce((sum, entry) => sum + entry.admitted - entry.requested, 0);
    const modelMs = measures.reduce((sum, entry) => sum + entry.responded - entry.admitted, 0);
    const firstReadyMs = result.saved[0]!.at;
    assert.equal(measures.length, reuse ? 4 : 5);
    assert.equal(fifoMs, !reuse && occupiedSlots === 1 ? 56_000 : 0);
    assert.equal(modelMs, reuse ? 4_000 : 5_000);
    assert.equal(firstReadyMs, fifoMs + modelMs);
    assert.equal(result.units[0]!.position, 1);
    assert.equal(result.units[0]!.round, 0);
    t.diagnostic(JSON.stringify({ simulated: true, reuse, occupiedSlots, calls: measures.length,
      fifoMs, modelMs, firstReadyMs }));
  });
}
