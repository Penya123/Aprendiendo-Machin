import type { WorkflowAgent, WorkflowStep } from "@deskathon/contracts";
import type { ReinforcementInput } from "../agents";
import type { EventRepository } from "../db/repositories/events";
import type { ReinforcementRepository } from "../db/repositories/reinforcements";
import type { Agents } from "./agents";

export interface ReinforcementWorkflowDeps {
  agents: Pick<Agents, "reforzar" | "corregirRefuerzo">;
  reinforcements: Pick<
    ReinforcementRepository,
    "findForWorkflow" | "markGenerating" | "saveContent" | "fail"
  >;
  events: Pick<EventRepository, "add">;
}

/** Redacta y revisa la práctica de un objetivo fallado, con una ronda de corrección. */
export async function generateReinforcement(
  reinforcementId: string,
  { agents, reinforcements, events }: ReinforcementWorkflowDeps,
): Promise<void> {
  const practice = await reinforcements.findForWorkflow(reinforcementId);
  if (!practice || (practice.status !== "queued" && practice.status !== "generating")) return;
  await reinforcements.markGenerating(reinforcementId);

  const { unit, objective, courseId, unitId } = practice;
  const log = (agent: WorkflowAgent, step: WorkflowStep, message: string) =>
    events.add({ courseId, unitId, reinforcementId, agent, step, message });

  const input: ReinforcementInput = {
    failedObjective: objective,
    selectedOption: practice.selectedOption,
    approvedLesson: {
      lessonMarkdown: unit.lessonMarkdown,
      exampleMarkdown: unit.exampleMarkdown,
      exercise: unit.exercise,
    },
    sources: unit.sources,
  };

  await log("designer", "reinforce", `Preparando una práctica sobre: ${objective}`);
  let result = await agents.reforzar(input);
  if (!result.review.approved) {
    await log("reviewer", "review", "El Revisor encontró observaciones en la práctica");
    // No se busca más evidencia: la corrección se limita a lo que respaldan la lección y sus fuentes.
    await log("designer", "reinforce", "Corrigiendo la práctica");
    result = await agents.corregirRefuerzo({
      ...input,
      previousReinforcement: result.reinforcement,
      review: result.review,
    });
  }

  // El Revisor compara con la lección. Si ella misma quedó con observaciones, su visto bueno no basta.
  const approved = result.review.approved && unit.status === "ready";
  await log(
    "reviewer",
    "review",
    result.review.approved ? "El Revisor aprobó la práctica" : "La práctica sigue con observaciones",
  );
  await reinforcements.saveContent(reinforcementId, { status: approved ? "ready" : "needs_review", ...result });
  await log(
    "system",
    "save",
    approved ? "Práctica de refuerzo lista" : "Práctica de refuerzo guardada con observaciones pendientes",
  );
}
