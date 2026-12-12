import type { Plan } from "@deskathon/contracts";
import { z } from "zod";
import { sourcesSchema, type LessonResearch } from "./types";

/** Solo salida interna del planificador; no cambia el contrato público del índice. */
export const firstLessonEvidenceSchema = z.object({
  objective: z.string(),
  coversObjective: z.boolean(),
  fragments: z.array(z.object({ sourceRef: z.string(), excerptIndex: z.number().int().min(0) })),
});
export type PlannedCourse = Plan & {
  // Los adaptadores anteriores pueden omitir la selección: eso exige una búsqueda específica.
  firstLessonEvidence?: z.infer<typeof firstLessonEvidenceSchema> | null;
};

/**
 * El planificador decide cobertura semántica dentro de su llamada existente. La app exige el objetivo
 * exacto y comprueba procedencia de TODOS los fragmentos. El Revisor sigue siendo obligatorio.
 */
export function firstLessonResearch(plan: PlannedCourse, research: LessonResearch): LessonResearch | null {
  const selection = firstLessonEvidenceSchema.safeParse(plan.firstLessonEvidence);
  const retrieved = sourcesSchema.safeParse(research.sources);
  if (!selection.success || !retrieved.success) return null;
  const { objective, coversObjective, fragments } = selection.data;
  if (!coversObjective || objective !== plan.units[0]?.objective || fragments.length === 0) return null;
  const byRef = new Map(retrieved.data.map(source => [source.ref, source]));
  const selected = new Map<string, Set<number>>();
  for (const { sourceRef, excerptIndex } of fragments) {
    if (!byRef.get(sourceRef)?.excerpts[excerptIndex]) return null;
    const indices = selected.get(sourceRef) ?? new Set<number>();
    indices.add(excerptIndex);
    selected.set(sourceRef, indices);
  }
  return {
    searchIds: research.searchIds,
    sources: retrieved.data.filter(source => selected.has(source.ref)).map(source => ({
      ...source, excerpts: source.excerpts.filter((_, i) => selected.get(source.ref)!.has(i)),
    })),
  };
}
