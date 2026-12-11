import { courseLevelSchema, createCourseRequestSchema, sourceSchema } from "@deskathon/contracts";
import { z } from "zod";

export const lessonInputSchema = createCourseRequestSchema.extend({
  title: z.string().trim().min(1).max(300),
  objective: z.string().trim().min(1).max(2000),
  level: courseLevelSchema.default("beginner"),
});
export type LessonInput = z.input<typeof lessonInputSchema>;

/** Los IDs se asignan en la app; Backend debe conservarlos al guardar sources. */
export const researchedSourceSchema = sourceSchema.extend({
  ref: z.string().regex(/^S[1-9]\d*$/),
  title: z.string().trim().min(1),
  excerpts: z.array(z.string().refine((text) => text.trim().length > 0)).min(1),
  query: z.string().min(1),
  retrievedAt: z.iso.datetime(),
});
export type ResearchedSource = z.infer<typeof researchedSourceSchema>;

export const sourcesSchema = z.array(researchedSourceSchema).min(1).superRefine((sources, ctx) => {
  for (const key of ["id", "ref", "url"] as const) {
    if (new Set(sources.map((source) => source[key])).size !== sources.length) {
      ctx.addIssue({ code: "custom", message: `Fuentes con ${key} duplicado` });
    }
  }
});

export interface LessonResearch {
  searchIds: string[];
  sources: ResearchedSource[];
}
