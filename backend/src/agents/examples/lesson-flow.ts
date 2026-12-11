import type { Lesson, Review } from "@deskathon/contracts";
import {
  investigarLeccion, redactarLeccion, revisarLeccion, LessonEvidenceError,
  type AgentOptions, type LessonInput, type LessonResearch,
} from "../index";

export interface ExampleResult {
  input: LessonInput;
  research: LessonResearch;
  lesson: Lesson | null;
  review: Review | null;
  citationCorrections: Review["corrections"];
  revisionRound: number;
  status: "generating" | "ready" | "needs_review";
}

/** Ejemplo local: una sola ronda automática, visible y sin publicar borradores rechazados. */
export async function runLessonExample(
  input: LessonInput,
  options: AgentOptions = {},
  checkpoint: (result: ExampleResult) => Promise<void> = async () => {},
  progress: (message: string) => void = () => {},
): Promise<ExampleResult> {
  progress("Investigador: ejecutando Parallel Search.");
  let research = await investigarLeccion(input, options);
  progress(`Investigador: ${research.sources.length} fuentes con fragmentos recuperados.`);
  const result: ExampleResult = {
    input, research, lesson: null, review: null, citationCorrections: [],
    revisionRound: 0, status: "generating",
  };
  await checkpoint(result);
  let previousLesson: Lesson | undefined;
  let previousReview: Review | undefined;

  for (let round = 0; round <= 1; round++) {
    result.revisionRound = round;
    if (round === 1) progress("Sistema: aplicando la única ronda automática de corrección.");
    progress("Diseñador: redactando una lección estructurada.");
    try {
      result.lesson = await redactarLeccion({
        ...input, sources: research.sources, previousLesson, review: previousReview,
      }, options);
      result.citationCorrections = [];
    } catch (error) {
      if (!(error instanceof LessonEvidenceError)) throw error;
      result.lesson = error.lesson;
      result.review = null;
      result.citationCorrections = error.corrections;
      result.status = round === 1 ? "needs_review" : "generating";
      progress("Sistema: citas inválidas; el borrador no se aprueba ni se publica.");
      await checkpoint(result);
      if (round === 1) return result;
      previousLesson = error.lesson;
      previousReview = { approved: false, needsMoreEvidence: false, missingEvidence: null,
        corrections: error.corrections };
      continue;
    }
    // Conservar el borrador aun si la llamada al Revisor falla.
    await checkpoint(result);
    progress("Revisor: comprobando afirmaciones, ejemplo, ejercicio y quiz.");
    result.review = await revisarLeccion({ ...input, lesson: result.lesson, sources: research.sources }, options);
    result.status = result.review.approved ? "ready" : round === 1 ? "needs_review" : "generating";
    await checkpoint(result);
    if (result.status !== "generating") return result;

    previousLesson = result.lesson;
    previousReview = result.review;
    if (result.review.needsMoreEvidence) {
      progress("Investigador: buscando la evidencia que pidió el Revisor.");
      research = await investigarLeccion({ ...input, missingEvidence: result.review.missingEvidence }, options);
      result.research = research;
      result.lesson = null;
      result.review = null;
      previousLesson = undefined; // Las refs del borrador anterior pertenecen a otra investigación.
      await checkpoint(result);
    }
  }
  throw new Error("La demo excedió su límite de corrección.");
}
