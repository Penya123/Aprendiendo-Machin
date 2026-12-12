import { createCourseRequestSchema, planSchema, type Plan } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { z } from "zod";
import { agentSettings, type AgentOptions } from "./model";
import { plannerInstructions } from "./prompts/planner";
import { evidenceSourcesSchema, lessonInputSchema } from "./types";

export const coursePlanInputSchema = createCourseRequestSchema.extend({
  sources: evidenceSourcesSchema,
});
export type CoursePlanInput = z.input<typeof coursePlanInputSchema>;

export async function planearCurso(input: CoursePlanInput, options: AgentOptions = {}): Promise<Plan> {
  const context = coursePlanInputSchema.parse(input);
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: plannerInstructions,
    prompt: JSON.stringify({ ...context,
      sources: context.sources.map(({ ref, title, url, excerpts }) => ({ ref, title, url, excerpts })),
    }),
    output: Output.object({ schema: planSchema }),
  });
  const plan = planSchema.parse(output);
  // Los límites coinciden con la entrada que después recibirán los agentes de cada unidad.
  for (const unit of plan.units) {
    lessonInputSchema.pick({ title: true, objective: true }).parse(unit);
  }
  const unique = (values: string[]) => new Set(values.map((text) => text.trim().toLocaleLowerCase("es"))).size;
  if (unique(plan.units.map((unit) => unit.title)) !== plan.units.length
    || unique(plan.units.map((unit) => unit.objective)) !== plan.units.length) {
    throw new Error("El plan repite títulos u objetivos; necesita unidades específicas y distintas.");
  }
  return plan;
}
