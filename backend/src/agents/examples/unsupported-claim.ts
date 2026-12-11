import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";
import { lessonSchema } from "@deskathon/contracts";
import { z } from "zod";
import { AGENT_MODEL, revisarLeccion } from "../index";
import { lessonInputSchema, sourcesSchema } from "../types";
import { assertUnsupportedClaimDetected, unsupportedClaim, withUnsupportedClaim } from "./unsupported";

async function main() {
  const artifactPath = resolve(process.argv[2] ?? "/tmp/deskathon-agents/pointers.json");
  const artifact = z.object({
    input: lessonInputSchema,
    research: z.object({ sources: sourcesSchema, searchIds: z.array(z.string()) }),
    lesson: lessonSchema,
  }).parse(JSON.parse(await readFile(artifactPath, "utf8")));
  const sources = artifact.research.sources;
  const lesson = withUnsupportedClaim(artifact.lesson, sources);
  console.error("Revisor: probando una afirmación sin respaldo con un fragmento auténtico.");
  const review = await revisarLeccion({ ...artifact.input, lesson, sources });
  const reportPath = resolve(dirname(artifactPath), `${basename(artifactPath, extname(artifactPath))}-unsupported-review.json`);
  const report = { unsupportedClaim, review, model: AGENT_MODEL,
    searchIds: artifact.research.searchIds, checkedAt: new Date().toISOString() };
  await writeFile(reportPath, JSON.stringify(report, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ ...report, reportPath }, null, 2));
  assertUnsupportedClaimDetected(review);
  console.log("OK: el Revisor identificó la afirmación sin respaldo sobre 128 bytes.");
}

main().catch((error: unknown) => {
  console.error("Falló la comprobación del Revisor:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
});
