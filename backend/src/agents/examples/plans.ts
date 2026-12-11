import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { AGENT_MODEL } from "../index";
import { createRealAgents } from "../../workflows/agents";

const outputPath = process.argv[2] ?? "/tmp/deskathon-agents/plans.json";

async function main() {
  const agents = createRealAgents();
  const runs = [];
  for (const topic of ["Punteros en C", "Probabilidad condicional"]) {
    const input = { topic, level: "beginner" as const, lessonCount: 3 };
    const start = performance.now();
    const plan = await agents.planear(input);
    const durationMs = Math.round(performance.now() - start);
    assert.equal(plan.units.length, input.lessonCount);
    runs.push({ input, plan, durationMs });
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, JSON.stringify({ model: AGENT_MODEL, checkedAt: new Date().toISOString(), runs }, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ topic, durationMs, ...plan }, null, 2));
  }
  console.log(`Planes y tiempos guardados en ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : "Falló la validación del plan real.");
  process.exitCode = 1;
});
