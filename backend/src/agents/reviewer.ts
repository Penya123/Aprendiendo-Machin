import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { citationProblems } from "./evidence";
import { agentSettings, type AgentOptions } from "./model";
import { reviewerInstructions } from "./prompts/reviewer";
import { lessonInputSchema, sourcesSchema, type LessonInput, type ResearchedSource } from "./types";

export async function revisarLeccion(
  input: LessonInput & { lesson: Lesson; sources: ResearchedSource[] },
  options: AgentOptions = {},
): Promise<Review> {
  const context = lessonInputSchema.parse(input);
  const lesson = lessonSchema.parse(input.lesson);
  const sources = sourcesSchema.parse(input.sources);
  const problems = citationProblems(lesson, sources);
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: reviewerInstructions,
    prompt: JSON.stringify({ ...context, lesson,
      sources: sources.map(({ ref, title, url, excerpts }) => ({ ref, title, url, excerpts })),
      citationProblems: problems }),
    output: Output.object({ schema: reviewSchema }),
  });
  const review = reviewSchema.parse(output);
  const corrections = [...review.corrections, ...problems];
  const needsMoreEvidence = review.needsMoreEvidence || problems.length > 0 || !!review.missingEvidence?.trim();
  const approved = review.approved && !needsMoreEvidence && corrections.length === 0;
  // Una aprobación contradictoria nunca debe publicar una lección.
  if (!approved && corrections.length === 0) {
    corrections.push({ target: "lesson", issue: "La revisión no aprobó el contenido sin indicar una corrección.",
      suggestion: "Revisar el respaldo de las afirmaciones y detallar los cambios antes de publicar." });
  }
  return reviewSchema.parse({
    approved, needsMoreEvidence,
    missingEvidence: needsMoreEvidence
      ? review.missingEvidence?.trim() || problems.map((problem) => problem.issue).join(" ") || "Falta evidencia para las afirmaciones señaladas."
      : null,
    corrections,
  });
}
