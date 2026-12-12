import { courseLevelSchema, createCourseRequestSchema, sourceSchema } from "@deskathon/contracts";
import { z } from "zod";

export const lessonInputSchema = createCourseRequestSchema.extend({
  title: z.string().trim().min(1).max(300),
  objective: z.string().trim().min(1).max(2000),
  level: courseLevelSchema.default("beginner"),
  uncoveredObjectives: z.array(z.string()).default([]),
});
export type LessonInput = z.input<typeof lessonInputSchema>;

/** Cómo se redacta la lección cuando las correcciones normales no bastaron. */
export interface LessonScope {
  /** Conservar solo el objetivo y los conceptos indispensables. */
  compact?: boolean;
  /** La siguiente lección del índice, que se enseña después y dentro de esta. */
  mergeWith?: { title: string; objective: string } | null;
}

/** Búsqueda del temario antes de fijar unidades y objetivos. */
export const courseResearchInputSchema = createCourseRequestSchema;
export type CourseResearchInput = z.input<typeof courseResearchInputSchema>;

/** Los IDs se asignan en la app; Backend debe conservarlos al guardar sources. */
export const evidenceSourceSchema = sourceSchema.extend({
  ref: z.string().regex(/^S[1-9]\d*$/),
  title: z.string().trim().min(1),
  excerpts: z.array(z.string().refine((text) => text.trim().length > 0)).min(1),
});
export const researchedSourceSchema = evidenceSourceSchema.extend({
  query: z.string().min(1),
  retrievedAt: z.iso.datetime(),
});
export type ResearchedSource = z.infer<typeof researchedSourceSchema>;

function uniqueSources(sources: z.infer<typeof evidenceSourceSchema>[], ctx: z.RefinementCtx) {
  for (const key of ["id", "ref", "url"] as const) {
    if (new Set(sources.map((source) => source[key])).size !== sources.length) {
      ctx.addIssue({ code: "custom", message: `Fuentes con ${key} duplicado` });
    }
  }
}

/** Fuentes ya guardadas: el refuerzo no necesita metadatos de búsqueda. */
export const evidenceSourcesSchema = z.array(evidenceSourceSchema).min(1).superRefine(uniqueSources);
export const sourcesSchema = z.array(researchedSourceSchema).min(1).superRefine(uniqueSources);

export interface LessonResearch {
  searchIds: string[];
  sources: ResearchedSource[];
}

/** La búsqueda funcionó, pero no hay fuentes utilizables: no es un fallo técnico que reintentar. */
export class NoEvidenceError extends Error {
  constructor() {
    super("La búsqueda no devolvió fuentes con fragmentos utilizables.");
    this.name = "NoEvidenceError";
  }
}
