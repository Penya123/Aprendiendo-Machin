import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { citationProblems } from "./evidence";
import { agentSettings, type AgentOptions } from "./model";
import { compactReviewInstructions, mergeReviewInstructions, reviewerInstructions } from "./prompts/reviewer";
import { reviewResult } from "./review-result";
import { lessonInputSchema, sourcesSchema, type LessonInput, type LessonScope, type ResearchedSource } from "./types";

export async function revisarLeccion(
  input: LessonInput & LessonScope & { lesson: Lesson; sources: ResearchedSource[] },
  options: AgentOptions = {},
): Promise<Review> {
  const context = lessonInputSchema.parse(input);
  const lesson = lessonSchema.parse(input.lesson);
  const sources = sourcesSchema.parse(input.sources);
  const problems = citationProblems(lesson, sources);
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: [
      reviewerInstructions,
      ...(input.compact ? [compactReviewInstructions] : []),
      ...(input.mergeWith ? [mergeReviewInstructions] : []),
    ].join("\n\n"),
    prompt: JSON.stringify({ ...context, ...(input.mergeWith ? { mergeWith: input.mergeWith } : {}), lesson,
      sources: sources.map(({ ref, title, url, excerpts }) => ({ ref, title, url, excerpts })),
      citationProblems: problems }),
    output: Output.object({ schema: reviewSchema }),
  });
  return reviewResult(output, problems);
}
