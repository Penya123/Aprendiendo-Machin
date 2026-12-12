import assert from "node:assert/strict";
import test from "node:test";
import { generarRefuerzo, investigarTemario, planearCurso } from "../src/agents";
import { reinforcementInputExample } from "../src/agents/examples/reinforcement-fixture";
import { loadConfig } from "../src/config";
import { createMockAgents, createRealAgents } from "../src/workflows/agents";

test("AGENTS=real conecta el planificador real y mock funciona sin credenciales", async (t) => {
  const config = loadConfig({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_SECRET_KEY: "test", AGENTS: "real" });
  const previousKey = process.env.AI_GATEWAY_API_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = previousKey;
  });
  process.env.AI_GATEWAY_API_KEY = "solo-prueba-no-se-usa-en-red";
  const agents = config.AGENTS === "real" ? createRealAgents() : createMockAgents();
  assert.equal(agents.planear, planearCurso);
  assert.equal(agents.investigarTemario, investigarTemario);
  assert.equal(agents.reforzar, generarRefuerzo);
  delete process.env.AI_GATEWAY_API_KEY;
  assert.throws(createRealAgents, /AI_GATEWAY_API_KEY/);
  const mock = createMockAgents({ delayMs: 0 });
  for (const topic of ["Punteros en C", "Probabilidad condicional"]) {
    const research = await mock.investigarTemario({ topic });
    const plan = await mock.planear({ topic, level: "beginner", sources: research.sources });
    assert.equal(plan.units.length, 3);
  }
  const practice = await mock.reforzar(reinforcementInputExample);
  assert.equal(practice.review.approved, true);
  assert.match(practice.reinforcement.contentMarkdown, /simulado/);
});
