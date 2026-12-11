import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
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
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: designerInstructions,
    prompt: JSON.stringify({
      ...lessonInput, sources,
      previousLesson: input.previousLesson ? lessonSchema.parse(input.previousLesson) : null,
      review: input.review ? reviewSchema.parse(input.review) : null,
    }),
    output: Output.object({ schema: lessonSchema }),
  });
  const lesson = lessonSchema.parse(output);
  const problems = citationProblems(lesson, sources);
  if (problems.length > 0) throw new LessonEvidenceError(problems);
  return lesson;
}
