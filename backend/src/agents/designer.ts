import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { z } from "zod";
import { citationProblems, evidencePassages, LessonEvidenceError } from "./evidence";
import { agentSettings, type AgentOptions } from "./model";
import { compactInstructions, designerInstructions, mergeInstructions } from "./prompts/designer";
import { lessonInputSchema, sourcesSchema, type LessonInput, type LessonScope, type ResearchedSource } from "./types";

/** Contiene respuestas correctas. El resultado es exclusivo del servidor. */
export async function redactarLeccion(
  input: LessonInput & LessonScope & { sources: ResearchedSource[]; previousLesson?: Lesson; review?: Review },
  options: AgentOptions = {},
): Promise<Lesson> {
  const lessonInput = lessonInputSchema.parse(input);
  const sources = sourcesSchema.parse(input.sources);
  const evidence = sources.map(({ ref, title, url, ...source }) => ({
    ref, title, url, excerpts: evidencePassages({ ref, title, url, ...source })
      .map((text, index) => ({ id: `E${index + 1}`, text })),
  }));
  const [firstCitation, ...otherCitations] = evidence.map((source) =>
    lessonSchema.shape.citations.element.omit({ excerpt: true }).extend({
      sourceRef: z.literal(source.ref),
      excerptId: z.enum(source.excerpts.map((excerpt) => excerpt.id)),
    }),
  );
  if (!firstCitation) throw new Error("Se necesita al menos una fuente para redactar.");
  // El modelo elige IDs; la app copia la evidencia literal al contrato Lesson.
  const groundedLessonSchema = lessonSchema.extend({
    citations: z.array(z.union([firstCitation, ...otherCitations])).min(1),
  });
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: [
      designerInstructions,
      ...(input.compact ? [compactInstructions] : []),
      ...(input.mergeWith ? [mergeInstructions] : []),
    ].join("\n\n"),
    prompt: JSON.stringify({
      ...lessonInput,
      ...(input.mergeWith ? { mergeWith: input.mergeWith } : {}),
      sources: evidence,
      previousLesson: input.previousLesson ? lessonSchema.parse(input.previousLesson) : null,
      review: input.review ? reviewSchema.parse(input.review) : null,
    }),
    output: Output.object({ schema: groundedLessonSchema }),
  });
  const lesson = lessonSchema.parse({
    ...output,
    citations: output.citations.map(({ sourceRef, claim, excerptId }) => {
      const excerpt = evidence.find((source) => source.ref === sourceRef)
        ?.excerpts.find((excerpt) => excerpt.id === excerptId)?.text;
      if (!excerpt) throw new Error("La cita no corresponde a un pasaje recuperado.");
      return { sourceRef, claim, excerpt };
    }),
  });
  const problems = citationProblems(lesson, sources);
  if (problems.length > 0) throw new LessonEvidenceError(problems, lesson);
  return lesson;
}
