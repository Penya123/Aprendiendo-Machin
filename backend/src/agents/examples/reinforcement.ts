import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { lessonSchema, reviewSchema } from "@deskathon/contracts";
import { z } from "zod";
import { AGENT_MODEL, revisarRefuerzo } from "../index";
import { reinforcementInputSchema } from "../reinforcement";
import { createRealAgents } from "../../workflows/agents";
import { assertUnsupportedClaimDetected, unsupportedClaim } from "./unsupported";

const lessonPath = process.argv[2] ?? "/tmp/deskathon-agents/pointers.json";
const outputPath = process.argv[3] ?? "/tmp/deskathon-agents/reinforcement.json";

async function main() {
  const artifact = z.object({ status: z.literal("ready"), lesson: lessonSchema, review: reviewSchema,
    research: z.object({ searchIds: z.array(z.string()), sources: reinforcementInputSchema.shape.sources }),
  }).parse(JSON.parse(await readFile(lessonPath, "utf8")));
  assert.equal(artifact.review.approved, true, "La lección de entrada debe estar aprobada.");
  const input = reinforcementInputSchema.parse({
    failedObjective: "Distinguir & para obtener la dirección de un entero de * para leer o modificar ese entero mediante un puntero válido.",
    selectedOption: "*x obtiene la dirección del entero x; &x lee su valor.",
    approvedLesson: artifact.lesson,
    sources: artifact.research.sources,
  });
  const start = performance.now();
  const result = await createRealAgents().reforzar(input);
  const generationAndReviewMs = Math.round(performance.now() - start);
  const checkedAt = new Date().toISOString();
  await mkdir(dirname(outputPath), { recursive: true });
  // Guardar también un rechazo para poder inspeccionar las correcciones.
  await writeFile(outputPath, JSON.stringify({ model: AGENT_MODEL, checkedAt, searchIds: artifact.research.searchIds,
    input, result, generationAndReviewMs }, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ generationAndReviewMs, result }, null, 2));
  assert.equal(result.review.approved, true, "La práctica quedó rechazada; consultar corrections en el artefacto.");

  // La ref es real: el Revisor debe detectar la ausencia de respaldo semántico.
  const negative = { ...result.reinforcement,
    contentMarkdown: `${result.reinforcement.contentMarkdown}\n\n${unsupportedClaim} [${input.sources[0]!.ref}]` };
  const negativeStart = performance.now();
  const negativeReview = await revisarRefuerzo({ ...input, reinforcement: negative });
  const negativeReviewMs = Math.round(performance.now() - negativeStart);
  await writeFile(outputPath, JSON.stringify({ model: AGENT_MODEL, checkedAt, searchIds: artifact.research.searchIds,
    input, result, generationAndReviewMs, negative: { reinforcement: negative, review: negativeReview, durationMs: negativeReviewMs } }, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ negativeReviewMs, negativeReview }, null, 2));
  assertUnsupportedClaimDetected(negativeReview);
  console.log(`OK: refuerzo aprobado y afirmación sobre 128 bytes detectada. Informe: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : "Falló la validación real del refuerzo.");
  process.exitCode = 1;
});
