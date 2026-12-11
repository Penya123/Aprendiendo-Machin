import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { z } from "zod";
import { citationProblems, LessonEvidenceError } from "./evidence";
import { agentSettings, type AgentOptions } from "./model";
import { designerInstructions } from "./prompts/designer";
import { lessonInputSchema, sourcesSchema, type LessonInput, type ResearchedSource } from "./types";

/** Contiene respuestas correctas. El resultado es exclusivo del servidor. */
export async function redactarLeccion(
  input: LessonInput & { sources: ResearchedSource[]; previousLesson?: Lesson; review?: Review },
  options: AgentOptions = {},
): Promise<Lesson> {
  const lessonInput = lessonInputSchema.parse(input);
  const sources = sourcesSchema.parse(input.sources);
  // El modelo solo puede elegir refs recuperadas, nunca UUID ni URLs como sourceRef.
  const groundedLessonSchema = lessonSchema.extend({
    citations: z.array(lessonSchema.shape.citations.element.extend({
      sourceRef: z.enum(sources.map((source) => source.ref)),
    })).min(1),
  });
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: designerInstructions,
    prompt: JSON.stringify({
      ...lessonInput,
      sources: sources.map(({ ref, title, url, excerpts }) => ({ ref, title, url, excerpts })),
      previousLesson: input.previousLesson ? lessonSchema.parse(input.previousLesson) : null,
      review: input.review ? reviewSchema.parse(input.review) : null,
    }),
    output: Output.object({ schema: groundedLessonSchema }),
  });
  const lesson = lessonSchema.parse(output);
  const problems = citationProblems(lesson, sources);
  if (problems.length > 0) throw new LessonEvidenceError(problems, lesson);
  return lesson;
}
