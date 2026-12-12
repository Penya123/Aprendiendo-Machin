import { lessonSchema, reinforcementSchema, reviewSchema, type Reinforcement, type Review } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { z } from "zod";
import { agentSettings, type AgentOptions } from "./model";
import { reinforcementInstructions, reinforcementReviewerInstructions } from "./prompts/reinforcement";
import { reviewResult } from "./review-result";
import { evidenceSourcesSchema } from "./types";

export const reinforcementInputSchema = z.object({
  failedObjective: z.string().trim().min(1).max(2000),
  /** Texto de la opción, no su UUID: el agente necesita conocer la confusión. */
  selectedOption: z.string().trim().min(1).max(2000),
  // No se requieren claves de respuestas ni se envían distractores del quiz como evidencia.
  approvedLesson: lessonSchema.pick({ lessonMarkdown: true, exampleMarkdown: true, exercise: true }),
  sources: evidenceSourcesSchema,
});
export type ReinforcementInput = z.infer<typeof reinforcementInputSchema>;
export interface ReinforcementResult {
  reinforcement: Reinforcement;
  review: Review;
}

function contextForModel(input: ReinforcementInput) {
  return { ...input, sources: input.sources.map(({ ref, title, url, excerpts }) => ({ ref, title, url, excerpts })) };
}

/** Exclusiva del servidor. El llamador debe entregar contenido previamente aprobado. */
export async function redactarRefuerzo(
  input: ReinforcementInput & { previousReinforcement?: Reinforcement; review?: Review },
  options: AgentOptions = {},
): Promise<Reinforcement> {
  const context = reinforcementInputSchema.parse(input);
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: reinforcementInstructions,
    prompt: JSON.stringify({
      ...contextForModel(context),
      previousReinforcement: input.previousReinforcement ? reinforcementSchema.parse(input.previousReinforcement) : null,
      review: input.review ? reviewSchema.parse(input.review) : null,
    }),
    output: Output.object({ schema: reinforcementSchema }),
  });
  return reinforcementSchema.parse(output);
}

export async function revisarRefuerzo(
  input: ReinforcementInput & { reinforcement: Reinforcement },
  options: AgentOptions = {},
): Promise<Review> {
  const context = reinforcementInputSchema.parse(input);
  const reinforcement = reinforcementSchema.parse(input.reinforcement);
  const content = [reinforcement.title, reinforcement.contentMarkdown, reinforcement.exercise.prompt,
    ...reinforcement.exercise.hints, reinforcement.exercise.solution].join("\n");
  const refs = new Set(context.sources.map((source) => source.ref));
  const unknownRefs = new Set([...content.matchAll(/\[(S[\w-]*)\]/g)]
    .map((match) => match[1]!).filter((ref) => !refs.has(ref)));
  const problems: Review["corrections"] = [...unknownRefs].map((ref) => ({
    target: "citations", excerpt: null, issue: `El marcador [${ref}] no pertenece a las fuentes de la lección.`,
    suggestion: "Usar solo fuentes recibidas y comprobar que sus fragmentos respalden la afirmación.",
  }));
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: reinforcementReviewerInstructions,
    prompt: JSON.stringify({ ...contextForModel(context), reinforcement, citationProblems: problems }),
    output: Output.object({ schema: reviewSchema }),
  });
  return reviewResult(output, problems);
}

/** Una redacción y una revisión: devuelve también el rechazo para que Evaluación lo gestione. */
export async function generarRefuerzo(input: ReinforcementInput, options: AgentOptions = {}): Promise<ReinforcementResult> {
  const context = reinforcementInputSchema.parse(input);
  const reinforcement = await redactarRefuerzo(context, options);
  const review = await revisarRefuerzo({ ...context, reinforcement }, options);
  return { reinforcement, review };
}
