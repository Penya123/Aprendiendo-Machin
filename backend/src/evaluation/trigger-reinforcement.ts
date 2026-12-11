import type { QuizResult, ReinforcementView } from "@deskathon/contracts";
import type { QuizUnit } from "../db/repositories/attempts";
import type { ReinforcementRepository } from "../db/repositories/reinforcements";
import type { JobQueue } from "../workflows/queue";

export interface TriggerDeps {
  reinforcements: Pick<ReinforcementRepository, "request" | "fail">;
  queue: JobQueue;
}

/**
 * Pide una práctica por objetivo fallado y encola solo las que hay que generar.
 * attemptIds relaciona cada pregunta con su intento guardado.
 */
export async function triggerReinforcements(
  { userId, unit, results, attemptIds }: {
    userId: string;
    unit: QuizUnit;
    results: QuizResult["results"];
    attemptIds: Map<string, string>;
  },
  { reinforcements, queue }: TriggerDeps,
): Promise<ReinforcementView[]> {
  // Si dos preguntas evalúan el mismo objetivo, basta con el primer error.
  const attemptByObjective = new Map<string, string>();
  for (const { questionId, failedObjective } of results) {
    if (failedObjective && !attemptByObjective.has(failedObjective)) {
      attemptByObjective.set(failedObjective, attemptIds.get(questionId)!);
    }
  }
  if (attemptByObjective.size === 0) return [];

  const { views, toGenerate } = await reinforcements.request({
    userId,
    courseId: unit.courseId,
    unitId: unit.id,
    failures: [...attemptByObjective].map(([objective, attemptId]) => ({ objective, attemptId })),
  });

  const notQueued = new Set<string>();
  for (const reinforcementId of toGenerate) {
    try {
      await queue.enqueue({ type: "reinforcement", reinforcementId });
    } catch (error) {
      // El intento ya está calificado y guardado: solo falla la práctica.
      console.error("No se pudo encolar la práctica:", error instanceof Error ? error.stack : error);
      await reinforcements.fail(reinforcementId, "No se pudo iniciar la práctica.");
      notQueued.add(reinforcementId);
    }
  }
  return views.map((view) => (notQueued.has(view.id) ? { ...view, status: "failed" } : view));
}
