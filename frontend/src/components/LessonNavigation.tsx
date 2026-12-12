import Link from "next/link";
import type { CourseResponse } from "@/lib/contracts";
import { lessonNeighbors } from "@/lib/course-view";
import { isInProgress } from "@/lib/status";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";
import { Spinner } from "./Spinner";

export function LessonNavigation({ course, unitId }: { course: CourseResponse | null; unitId: string }) {
  const { prev, next } = lessonNeighbors(course?.units ?? [], unitId);
  return <nav aria-label="Otras lecciones" className="grid gap-3 border-t border-line pt-8 sm:grid-cols-2">
    {prev ? <Link href={`/courses/${course!.id}/units/${prev.id}`} transitionTypes={["nav-back"]}
      className="ficha group flex items-center gap-3 px-4 py-3 hover:border-line-strong">
      <ChevronLeftIcon className="shrink-0 text-ink-muted" />
      <span className="min-w-0"><span className="block text-sm text-ink-muted">Anterior</span><span className="font-bold">{prev.title}</span></span>
    </Link> : <span className="hidden sm:block" />}
    {next ? <Link href={`/courses/${course!.id}/units/${next.id}`} transitionTypes={["nav-forward"]}
      className="group flex items-center justify-end gap-3 rounded-lg bg-sello px-4 py-3 text-end text-sello-ink hover:bg-sello-hover">
      <span className="min-w-0"><span className="block text-sm opacity-90">Siguiente</span><span className="font-bold">{next.title}</span></span>
      <ChevronRightIcon className="shrink-0" />
    </Link> : course && isInProgress(course.status) ? <p className="flex items-center gap-2 text-ink-muted sm:justify-end">
      <Spinner label="Preparando contenido" />Preparando contenido…
    </p> : null}
  </nav>;
}
