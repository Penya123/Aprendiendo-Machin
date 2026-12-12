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

/** Un progreso ilegible (p. ej. de otra versión) se descarta: la lección empieza de nuevo. */
export function parseState(saved: unknown): LessonState {
  const state = lessonStateSchema.safeParse(saved);
  if (!state.success) return initialState;
  // Checkpoints anteriores podían dejar la corrección en write después de buscar evidencia.
  // Conservamos el paso y el presupuesto; solo activamos las instrucciones de rescate compacto.
  return state.data.phase === "write" && state.data.round > 0
    ? { ...state.data, phase: "compact" }
    : state.data;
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
  // Solo una corrección del borrador inicial. Compactar es esa corrección, no otra fase de intentos.
  if (state.phase === "write" && state.round === 0 && state.research && lesson) {
    return { ...rejected, phase: "compact",
      round: 1, next: review.needsMoreEvidence ? "research" : "draft" };
  }
  if (state.phase !== "merge" && nextUnitId) {
    // El borrador rechazado se descarta: la fusión se redacta desde ambos objetivos y la evidencia.
    return { ...rejected, phase: "merge", round: 0, next: "research",
      lesson: null, review: null, absorbedUnitId: nextUnitId };
  }
  return { ...rejected, next: "close" };
}

/** Rechazo que pone la app, no el Revisor. */
export function appRejection(corrections: Review["corrections"], missingEvidence: string | null): Review {
  return { approved: false, needsMoreEvidence: missingEvidence !== null, missingEvidence, corrections };
}

/** Motivo editorial concreto, tomado de la revisión guardada, sin atribuir todo a las fuentes. */
export function rejectionReason(review: Review | null): string {
  if (!review) return "Rechazo editorial: no se pudo completar una revisión aprobada.";
  const issues = review.corrections.map(({ issue }) => issue.trim()).filter(Boolean).join(" ");
  const invalidCitations = review.corrections.length > 0
    && review.corrections.every(({ target }) => target === "citations");
  const label = invalidCitations ? "Citas inválidas"
    : review.needsMoreEvidence ? "Falta evidencia indispensable" : "Rechazo editorial";
  const detail = review.needsMoreEvidence && !invalidCitations
    ? review.missingEvidence?.trim() || issues : issues;
  return `${label}: ${detail || "la revisión no aprobó el contenido"}`;
}
