import type { Lesson, Review } from "@deskathon/contracts";
import { citationProblems } from "../evidence";
import type { ResearchedSource } from "../types";

export const unsupportedClaim = "La norma C garantiza que todo puntero ocupa exactamente 128 bytes en cualquier implementación.";

/** Inserta un error semántico conservando una fuente y un fragmento auténticos. */
export function withUnsupportedClaim(lesson: Lesson, sources: ResearchedSource[]): Lesson {
  const source = sources[0];
  const excerpt = source?.excerpts[0];
  if (!source || !excerpt) throw new Error("Se necesita al menos una fuente con fragmentos.");
  const modified = structuredClone(lesson);
  modified.lessonMarkdown += `\n\n${unsupportedClaim} [${source.ref}]`;
  modified.citations.push({ sourceRef: source.ref, claim: unsupportedClaim, excerpt });
  if (citationProblems(modified, sources).length !== 0) {
    throw new Error("El caso negativo debe pasar las comprobaciones de procedencia literal.");
  }
  return modified;
}

export function assertUnsupportedClaimDetected(review: Review): void {
  if (review.approved || !review.corrections.some((correction) =>
    /128/.test(`${correction.issue} ${correction.suggestion}`),
  )) {
    throw new Error("El Revisor no identificó explícitamente la afirmación sin respaldo sobre 128 bytes.");
  }
}
