import { generateUnit, planCourse, settleCourse, type WorkflowDeps } from "./generate-course";
import type { Job } from "./queue";

/**
 * Ejecuta un mensaje de la cola. Lo usan la cola local y, después, el worker de SQS.
 * Tras el último intento deja el curso o la unidad en failed: el frontend sondea
 * mientras algo siga en queued o generating.
 */
export async function processJob(
  job: Job,
  { lastAttempt }: { lastAttempt: boolean },
  deps: WorkflowDeps,
): Promise<void> {
  try {
    if (job.type === "plan") await planCourse(job.courseId, deps);
    else await generateUnit(job.unitId, deps);
  } catch (error) {
    if (lastAttempt) await closeAsFailed(job, deps);
    else await announceRetry(job, deps);
    throw error; // la cola lo registra y decide si lo vuelve a entregar
  }
}

async function closeAsFailed(job: Job, deps: WorkflowDeps): Promise<void> {
  const { courses, units, events } = deps;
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
}

async function announceRetry(job: Job, { units, events }: WorkflowDeps): Promise<void> {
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
