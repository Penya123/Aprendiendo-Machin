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
    <section aria-labelledby="progress-heading" className="hoja p-5">
      <p className="rotulo">Taller de los agentes</p>
      <h2 id="progress-heading" className="titular mt-2 text-[1.6rem]">
        Progreso de la generación
      </h2>

      <label htmlFor="course-progress" className="mt-4 block font-serif text-ink-muted">
        {progressLabel}
      </label>
      {planned ? (
        <progress id="course-progress" className="progress-bar mt-2" max={total} value={ready} />
      ) : (
        <progress id="course-progress" className="progress-bar mt-2" />
      )}

      {events.length > 0 && (
        <div className="mt-5">
          <h3 className="rotulo">Actividad de los agentes</h3>
          <ol className="mt-2 divide-y divide-line border-y border-line">
            {events.map((event) => {
              const Icon = event.step === "error" ? AlertIcon : AGENT_ICON[event.agent];
              return (
                <li key={event.id} className="flex items-start gap-2.5 py-2.5 text-sm">
                  <span
                    className={`mt-0.5 inline-grid size-6 shrink-0 place-items-center border ${
                      event.step === "error" ? "border-danger/40 bg-danger-soft text-danger" : "border-line text-brand"
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-bold tracking-[-0.01em] text-ink">{AGENT_LABEL[event.agent]}</span>
                    <span className="text-ink-muted"> · {event.message}</span>
                  </span>
                  <time dateTime={event.createdAt} className="shrink-0 font-mono text-[0.7rem] text-ink-muted tabular-nums">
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
