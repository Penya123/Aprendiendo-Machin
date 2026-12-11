import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { runLessonExample } from "./lesson-flow";

const input = {
  topic: "Punteros en C",
  title: "Direcciones y desreferencia",
  objective: "Usar & para obtener la dirección de un entero y * para leer o modificar ese entero con un puntero válido.",
  level: "beginner" as const,
};

async function main() {
  const artifactPath = resolve(process.argv[2] ?? "/tmp/deskathon-agents/pointers.json");
  // Artefacto local de servidor: incluye las respuestas correctas del quiz.
  await mkdir(dirname(artifactPath), { recursive: true });
  const result = await runLessonExample(input, {}, async (checkpoint) => {
    await writeFile(artifactPath, JSON.stringify(checkpoint, null, 2), { mode: 0o600 });
  }, console.error);
  console.log(JSON.stringify({
    artifactPath, status: result.status, revisionRound: result.revisionRound,
    searchIds: result.research.searchIds,
    sources: result.research.sources.map(({ ref, title, url }) => ({ ref, title, url })),
    questions: result.lesson?.questions.length ?? 0, review: result.review,
    citationCorrections: result.citationCorrections,
  }, null, 2));
  if (result.status !== "ready") process.exitCode = 1;
}

main().catch((error: unknown) => {
  // No imprimir cuerpos HTTP ni errores crudos que puedan incluir credenciales.
  console.error("Falló la demo de agentes:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
});
