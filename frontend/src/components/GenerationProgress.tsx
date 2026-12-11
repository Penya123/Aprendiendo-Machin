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
    <section aria-labelledby="progress-heading" className="panel p-5">
      <h2 id="progress-heading" className="heading text-lg">
        {course.status === "failed" ? "Generación detenida" : planned && ready === total ? "Curso listo" : "Preparando tu curso"}
      </h2>

      <label htmlFor="course-progress" className="meta mt-3 block">
        {progressLabel}
      </label>
      {planned ? (
        <progress id="course-progress" className="progress-bar mt-2" max={total} value={ready} />
      ) : (
        <progress id="course-progress" className="progress-bar mt-2" />
      )}

      {events.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-bold text-ink">Lo que hicieron los agentes</h3>
          <ol className="mt-3 space-y-3">
            {events.map((event) => {
              const Icon = event.step === "error" ? AlertIcon : AGENT_ICON[event.agent];
              return (
                <li key={event.id} className="flex items-start gap-3 text-sm">
                  <span
                    className={`inline-grid size-7 shrink-0 place-items-center rounded-full ${
                      event.step === "error" ? "bg-danger-soft text-danger" : "bg-surface-muted text-brand"
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1 pt-1">
                    <span className="font-bold text-ink">{AGENT_LABEL[event.agent]}:</span>{" "}
                    <span className="text-ink-muted">{event.message}</span>
                  </span>
                  <time dateTime={event.createdAt} className="meta shrink-0 pt-1 text-xs tabular-nums">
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
