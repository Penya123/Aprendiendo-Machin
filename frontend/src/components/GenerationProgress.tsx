import type { CourseResponse, WorkflowAgent } from "@/lib/contracts";
import { AGENT_LABEL } from "@/lib/status";
import { AlertIcon, CogIcon, PenIcon, SearchIcon, ShieldIcon } from "./Icons";

const AGENT_ICON: Record<WorkflowAgent, typeof SearchIcon> = {
  designer: PenIcon,
  researcher: SearchIcon,
  reviewer: ShieldIcon,
  system: CogIcon,
};

const timeFormat = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" });

/**
 * Tarjeta de préstamo: cada acción real de los agentes es un renglón con su hora,
 * como los sellos de fecha de una tarjeta de biblioteca.
 */
export function GenerationProgress({ course }: { course: CourseResponse }) {
  const ready = course.units.filter((u) => u.status === "ready").length;
  const total = course.units.length;
  const planned = course.units.length > 0;
  const events = (course.events ?? []).slice(-8);
  const progressLabel = planned
    ? `${ready} de ${total} ${total === 1 ? "lección lista" : "lecciones listas"}`
    : course.status === "failed"
      ? "La generación se detuvo"
      : "Preparando el índice del curso…";

  return (
    <section aria-labelledby="progress-heading" className="ficha overflow-hidden">
      <div className="ficha-cabecera px-5 pt-4 pb-3">
        <h2 id="progress-heading" className="heading text-xl">
          {course.status === "failed" ? "Generación detenida" : course.status === "partial" ? "Curso terminado" : planned && ready === total ? "Curso listo" : "Preparando tu curso"}
        </h2>
        <label htmlFor="course-progress" className="dato mt-2 block text-ink-muted">
          {progressLabel}
        </label>
        {planned ? (
          <progress id="course-progress" className="progress-bar mt-2" max={total} value={ready} />
        ) : (
          <progress id="course-progress" className="progress-bar mt-2" />
        )}
      </div>

      {events.length > 0 && (
        <div className="px-5 pt-3 pb-4">
          <h3 className="text-sm font-bold text-ink">Tarjeta de actividad</h3>
          <ol className="mt-1">
            {events.map((event) => {
              const Icon = event.step === "error" ? AlertIcon : AGENT_ICON[event.agent];
              const error = event.step === "error";
              return (
                <li
                  key={event.id}
                  className="grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] items-start gap-x-2 border-b border-renglon py-2 text-sm last:border-b-0"
                >
                  <time dateTime={event.createdAt} className="dato pt-px text-xs text-sello">
                    {timeFormat.format(new Date(event.createdAt))}
                  </time>
                  <span className={`pt-0.5 ${error ? "text-danger" : "text-ink-muted"}`}>
                    <Icon />
                  </span>
                  <span className="min-w-0">
                    <span className={`font-bold ${error ? "text-danger" : "text-ink"}`}>{AGENT_LABEL[event.agent]}:</span>{" "}
                    <span className="text-ink-muted">{event.message}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
