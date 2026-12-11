import type { CourseResponse, WorkflowAgent } from "@/lib/contracts";
import { AGENT_LABEL } from "@/lib/status";
import { AlertIcon, CogIcon, PenIcon, SearchIcon, ShieldIcon } from "./Icons";

const AGENT_ICON: Record<WorkflowAgent, typeof SearchIcon> = {
  designer: PenIcon,
  researcher: SearchIcon,
  reviewer: ShieldIcon,
  system: CogIcon,
};

const timeFormat = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function GenerationProgress({ course }: { course: CourseResponse }) {
  const ready = course.units.filter((u) => u.status === "ready").length;
  const total = course.units.length || course.lessonCount;
  const planned = course.units.length > 0;
  const events = (course.events ?? []).slice(-8);
  const progressLabel = planned
    ? `${ready} de ${total} lecciones listas`
    : course.status === "failed"
      ? "La generación se detuvo"
      : "Preparando el índice del curso…";

  return (
    <section aria-labelledby="progress-heading" className="rounded-xl border border-line bg-surface p-5">
      <h2 id="progress-heading" className="font-serif text-lg font-semibold">
        Progreso de la generación
      </h2>

      <label htmlFor="course-progress" className="mt-3 block text-sm text-ink-muted">
        {progressLabel}
      </label>
      {planned ? (
        <progress id="course-progress" className="progress-bar mt-2" max={total} value={ready} />
      ) : (
        <progress id="course-progress" className="progress-bar mt-2" />
      )}

      {events.length > 0 && (
        <div className="mt-5">
          <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Actividad de los agentes</h3>
          <ol className="mt-2 space-y-2">
            {events.map((event) => {
              const Icon = event.step === "error" ? AlertIcon : AGENT_ICON[event.agent];
              return (
                <li key={event.id} className="flex items-start gap-2.5 text-sm">
                  <span
                    className={`mt-0.5 inline-grid size-6 shrink-0 place-items-center rounded-full border border-line ${
                      event.step === "error" ? "bg-danger-soft text-danger" : "bg-surface-muted text-brand"
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{AGENT_LABEL[event.agent]}</span>
                    <span className="text-ink-muted"> · {event.message}</span>
                  </span>
                  <time dateTime={event.createdAt} className="shrink-0 text-xs text-ink-muted tabular-nums">
                    {timeFormat.format(new Date(event.createdAt))}
                  </time>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
