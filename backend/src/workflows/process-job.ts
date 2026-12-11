import { enqueueNextUnit, generateUnit, planCourse, settleCourse, type WorkflowDeps as CourseWorkflowDeps } from "./generate-course";
import { generateReinforcement, type ReinforcementWorkflowDeps } from "./generate-reinforcement";
import type { Job } from "./queue";

export type WorkflowDeps = CourseWorkflowDeps & ReinforcementWorkflowDeps;

/**
 * Ejecuta un mensaje de la cola. Lo usan la cola local y, después, el worker de SQS.
 * Tras el último intento deja el curso, la unidad o la práctica en failed: el frontend sondea
 * mientras algo siga en queued o generating.
 */
export async function processJob(
  job: Job,
  { lastAttempt }: { lastAttempt: boolean },
  deps: WorkflowDeps,
): Promise<void> {
  try {
    if (job.type === "plan") await planCourse(job.courseId, deps);
    else if (job.type === "unit") await generateUnit(job.unitId, deps);
    else await generateReinforcement(job.reinforcementId, deps);
  } catch (error) {
    if (lastAttempt) await closeAsFailed(job, deps);
    else await announceRetry(job, deps);
    throw error; // la cola lo registra y decide si lo vuelve a entregar
  }
}

async function closeAsFailed(job: Job, deps: WorkflowDeps): Promise<void> {
  const { courses, units, reinforcements, events } = deps;
  if (job.type === "plan") {
    await courses.fail(job.courseId, "No se pudo preparar el curso. Inténtalo de nuevo.");
    await events.add({
      courseId: job.courseId,
      agent: "system",
      step: "error",
      message: "No se pudo preparar el curso",
    });
    return;
  }
  if (job.type === "reinforcement") {
    await reinforcements.fail(job.reinforcementId, "No se pudo preparar la práctica.");
    const practice = await reinforcements.findForWorkflow(job.reinforcementId);
    if (!practice) return;
    await events.add({
      courseId: practice.courseId,
      unitId: practice.unitId,
      reinforcementId: practice.id,
      agent: "system",
      step: "error",
      message: "No se pudo preparar la práctica de refuerzo",
    });
    return;
  }
  await units.fail(job.unitId, "No se pudo generar la lección.");
  const unit = await units.findForWorkflow(job.unitId);
  if (!unit) return;
  await events.add({
    courseId: unit.courseId,
    unitId: unit.id,
    agent: "system",
    step: "error",
    message: `No se pudo generar la lección ${unit.position}`,
  });
  await settleCourse(unit.courseId, deps);
  await enqueueNextUnit(unit.courseId, deps);
}

async function announceRetry(job: Job, { units, reinforcements, events }: WorkflowDeps): Promise<void> {
  if (job.type === "reinforcement") {
    const practice = await reinforcements.findForWorkflow(job.reinforcementId).catch(() => null);
    if (!practice) return;
    await events.add({
      courseId: practice.courseId,
      unitId: practice.unitId,
      reinforcementId: practice.id,
      agent: "system",
      step: "retry",
      message: "Reintentando la práctica de refuerzo",
    });
    return;
  }
  const unit = job.type === "unit" ? await units.findForWorkflow(job.unitId).catch(() => null) : null;
  const courseId = job.type === "plan" ? job.courseId : unit?.courseId;
  if (!courseId) return;
  await events.add({
    courseId,
    unitId: unit?.id,
    agent: "system",
    step: "retry",
    message: unit ? `Reintentando la lección ${unit.position}` : "Reintentando el plan del curso",
  });
}
