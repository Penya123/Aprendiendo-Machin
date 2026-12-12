import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { AGENT_MODEL } from "../index";
import { createRealAgents } from "../../workflows/agents";

const outputPath = process.argv[2] ?? "/tmp/deskathon-agents/adaptive-plans.json";

async function main() {
  const agents = createRealAgents();
  const runs = [];
  for (const input of [
    { topic: "Operador de dirección en C", level: "beginner" as const },
    { topic: "Probabilidad y estadística", level: "intermediate" as const },
  ]) {
    const start = performance.now();
    const research = await agents.investigarTemario(input);
    const researchMs = Math.round(performance.now() - start);
    const planStart = performance.now();
    const plan = await agents.planear({ ...input, sources: research.sources });
    const planMs = Math.round(performance.now() - planStart);
    const durationMs = Math.round(performance.now() - start);
    assert.ok(plan.units.length >= 1 && plan.units.length <= 20);
    runs.push({ input, research, plan, researchMs, planMs, durationMs });
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, JSON.stringify({ model: AGENT_MODEL, checkedAt: new Date().toISOString(), runs }, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ ...input, researchMs, planMs, durationMs, searchIds: research.searchIds, sources: research.sources.map(({title,url}) => ({title,url})), ...plan }, null, 2));
  }
  assert.ok(runs[1]!.plan.units.length > runs[0]!.plan.units.length, "El tema amplio debe tener más unidades que el puntual.");
  console.log(`Planes y tiempos guardados en ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : "Falló la validación del plan real.");
  process.exitCode = 1;
});
