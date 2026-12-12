import type { CourseResponse, WorkflowAgent } from "@/lib/contracts";
import { ACTIVITY_LABEL } from "@/lib/course-view";
import { AGENT_LABEL } from "@/lib/status";
import { CogIcon, PenIcon, SearchIcon, ShieldIcon } from "./Icons";

const AGENT_ICON: Record<WorkflowAgent, typeof SearchIcon> = {
  designer: PenIcon, researcher: SearchIcon, reviewer: ShieldIcon, system: CogIcon,
};
const timeFormat = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" });

export function GenerationProgress({ course }: { course: CourseResponse }) {
  const events = course.events.slice(-8);
  const label = course.initialLessonCount === null ? "Preparando el plan del curso"
    : ACTIVITY_LABEL[events.at(-1)?.step ?? "research"];
  return <section aria-labelledby="progress-heading" className="ficha overflow-hidden">
    <div className="ficha-cabecera px-5 pt-4 pb-3">
      <h2 id="progress-heading" className="heading text-xl">Preparando tu curso</h2>
      <label htmlFor="course-progress" className="dato mt-2 block text-ink-muted">{label}</label>
      <progress id="course-progress" className="progress-bar mt-2" />
    </div>
    {events.length > 0 && <div className="px-5 pt-3 pb-4">
      <h3 className="text-sm font-bold text-ink">Tarjeta de actividad</h3>
      <ol className="mt-1">{events.map(event => {
        const Icon = AGENT_ICON[event.agent];
        return <li key={event.id} className="grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] items-start gap-x-2 border-b border-renglon py-2 text-sm last:border-b-0">
          <time dateTime={event.createdAt} className="dato pt-px text-xs text-sello">{timeFormat.format(new Date(event.createdAt))}</time>
          <span className="pt-0.5 text-ink-muted"><Icon /></span>
          <span className="min-w-0"><span className="font-bold text-ink">{AGENT_LABEL[event.agent]}:</span>{" "}
            <span className="text-ink-muted">{ACTIVITY_LABEL[event.step]}</span>
          </span>
        </li>;
      })}</ol>
    </div>}
  </section>;
}
