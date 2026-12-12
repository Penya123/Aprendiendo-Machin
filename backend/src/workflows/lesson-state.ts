import { lessonSchema, reviewSchema, type Lesson, type Review } from "@deskathon/contracts";
import { z } from "zod";
import { researchedSourceSchema } from "../agents";

/**
 * Progreso de una lección, guardado en unit_drafts después de cada paso. Es lo único que se necesita
 * para retomarla tras un fallo o un reinicio. Incluye las respuestas del quiz: solo servidor.
 */
export const lessonStateSchema = z.object({
  /** write: corregir lo señalado · compact: solo lo indispensable · merge: combinar con la siguiente. */
  phase: z.enum(["write", "compact", "merge"]),
  /** Correcciones hechas en esta fase. Solo las gasta un rechazo, nunca un fallo técnico. */
  round: z.number().int().min(0),
  /** Correcciones en total, para units.revision_round. */
  corrections: z.number().int().min(0),
  /** Paso pendiente. */
  next: z.enum(["research", "draft", "review", "publish", "close"]),
  research: z.object({ searchIds: z.array(z.string()), sources: z.array(researchedSourceSchema) }).nullable(),
  lesson: lessonSchema.nullable(),
  review: reviewSchema.nullable(),
  /** Lección que se está absorbiendo; solo en la fase merge. */
  absorbedUnitId: z.string().nullable(),
});
export type LessonState = z.infer<typeof lessonStateSchema>;

export const initialState: LessonState = {
  phase: "write", round: 0, corrections: 0, next: "research",
  research: null, lesson: null, review: null, absorbedUnitId: null,
};

/** Correcciones permitidas en cada fase antes de pasar a la siguiente. */
export const MAX_ROUNDS: Record<LessonState["phase"], number> = { write: 2, compact: 1, merge: 1 };

/** Un progreso ilegible (p. ej. de otra versión) se descarta: la lección empieza de nuevo. */
export function parseState(saved: unknown): LessonState {
  const state = lessonStateSchema.safeParse(saved);
  return state.success ? state.data : initialState;
}

/**
 * Qué hacer tras un rechazo: corregir, compactar, fusionar con la siguiente o cerrar.
 * nextUnitId es la siguiente lección del índice si todavía no empezó.
 */
export function afterRejection(
  state: LessonState,
  { lesson, review }: { lesson: Lesson | null; review: Review },
  nextUnitId: string | null,
): LessonState {
  const rejected = { ...state, lesson, review, corrections: state.corrections + 1 };
  if (state.round < MAX_ROUNDS[state.phase]) {
    return { ...rejected, round: state.round + 1, next: review.needsMoreEvidence ? "research" : "draft" };
  }
  // Sin ninguna fuente no hay nada que compactar.
  if (state.phase === "write" && state.research && lesson) {
    return { ...rejected, phase: "compact", round: 0, next: "draft" };
  }
  if (state.phase !== "merge" && nextUnitId) {
    return { ...rejected, phase: "merge", round: 0, next: "research", absorbedUnitId: nextUnitId };
  }
  return { ...rejected, next: "close" };
}

/** Rechazo que pone la app, no el Revisor. */
export function appRejection(corrections: Review["corrections"], missingEvidence: string | null): Review {
  return { approved: false, needsMoreEvidence: missingEvidence !== null, missingEvidence, corrections };
}
