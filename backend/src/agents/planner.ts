import { courseLevelSchema, createCourseRequestSchema, planSchema, type Plan } from "@deskathon/contracts";
import { generateText, Output } from "ai";
import { z } from "zod";
import { agentSettings, type AgentOptions } from "./model";
import { plannerInstructions } from "./prompts/planner";
import { lessonInputSchema } from "./types";

export const coursePlanInputSchema = createCourseRequestSchema.extend({
  level: courseLevelSchema,
  lessonCount: z.number().int().min(1).max(20),
});
export type CoursePlanInput = z.infer<typeof coursePlanInputSchema>;

/** Error recuperable por la cola: no guardar ni truncar un índice incompleto. */
export class CoursePlanError extends Error {
  constructor(public readonly expected: number, public readonly actual: number) {
    super(`El plan trae ${actual} unidades y se pidieron ${expected}`);
    this.name = "CoursePlanError";
  }
}

export async function planearCurso(input: CoursePlanInput, options: AgentOptions = {}): Promise<Plan> {
  const context = coursePlanInputSchema.parse(input);
  const { output } = await generateText({
    ...agentSettings(options),
    instructions: plannerInstructions,
    prompt: JSON.stringify(context),
    output: Output.object({ schema: planSchema }),
  });
  const plan = planSchema.parse(output);
  if (plan.units.length !== context.lessonCount) {
    throw new CoursePlanError(context.lessonCount, plan.units.length);
  }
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
