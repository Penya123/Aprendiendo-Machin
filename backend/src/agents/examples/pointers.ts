import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { investigarLeccion, redactarLeccion, revisarLeccion } from "../index";

const input = {
  topic: "Punteros en C",
  title: "Direcciones y desreferencia",
  objective: "Usar & para obtener la dirección de un entero y * para leer o modificar ese entero con un puntero válido.",
  level: "beginner" as const,
};

async function main() {
  const artifactPath = resolve(process.argv[2] ?? "/tmp/deskathon-agents/pointers.json");
  console.error("Investigador: ejecutando Parallel Search.");
  const research = await investigarLeccion(input);
  console.error(`Investigador: ${research.sources.length} fuentes con fragmentos recuperados.`);
  console.error("Diseñador: redactando una lección estructurada.");
  const lesson = await redactarLeccion({ ...input, sources: research.sources });
  console.error("Revisor: comprobando afirmaciones, ejemplo, ejercicio y quiz.");
  const review = await revisarLeccion({ ...input, lesson, sources: research.sources });
  const result = {
    input, research, lesson, review,
    status: review.approved ? "ready" : "needs_review",
  };
  // Artefacto local de servidor: incluye las respuestas correctas del quiz.
  await mkdir(dirname(artifactPath), { recursive: true });
  await writeFile(artifactPath, JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({
    artifactPath, status: result.status, searchIds: research.searchIds,
    sources: research.sources.map(({ ref, title, url }) => ({ ref, title, url })),
    questions: lesson.questions.length, review,
  }, null, 2));
  if (!review.approved) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // No imprimir cuerpos HTTP ni errores crudos que puedan incluir credenciales.
  console.error("Falló la demo de agentes:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
});
