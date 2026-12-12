import Link from "next/link";
import { callNumber } from "@/lib/call-number";
import type { CourseResponse } from "@/lib/contracts";
import { approvedUnits, availableLessons } from "@/lib/course-view";
import { isInProgress, LEVEL_LABEL } from "@/lib/status";
import { CourseIndex } from "./CourseIndex";
import { ExportToDeska } from "./ExportToDeska";
import { GenerationProgress } from "./GenerationProgress";
import { ChevronLeftIcon } from "./Icons";

/** Una misma presentación para todos los cursos terminados, con sus lecciones disponibles. */
export function CourseView({ course }: { course: CourseResponse }) {
  const ready = approvedUnits(course.units);
  const generating = isInProgress(course.status);
  const estimate = course.initialLessonCount ?? course.lessonCount;
  const first = ready[0];
  return (
    <>
      <nav aria-label="Ruta de navegación" className="meta">
        <Link href="/" transitionTypes={["nav-back"]} className="inline-flex min-h-11 items-center gap-1 hover:text-sello">
          <ChevronLeftIcon />Nuevo curso
        </Link>
      </nav>
      <header className="cajon mt-3 grid gap-8 px-5 py-7 sm:px-9 sm:py-9 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-center">
        <div className="min-w-0">
          <h1 className="heading max-w-[22ch] text-[clamp(2.1rem,1.4rem+2.8vw,3.5rem)] leading-[1.06] text-cajon-ink">
            {course.title ?? course.topic}
          </h1>
          {course.summary && <p className="mt-4 max-w-[60ch] font-serif text-[1.15rem] leading-relaxed text-cajon-ink/90">{course.summary}</p>}
          <p className="dato mt-4 text-cajon-ink-muted">{LEVEL_LABEL[course.level]}</p>
          {generating && <p className="mt-3 text-cajon-ink">
            {estimate === null ? "Preparando el plan del curso" : `El plan inicial contempla hasta ${estimate} ${estimate === 1 ? "lección" : "lecciones"}`}
          </p>}
          {first ? <>
            <p className="mt-3 text-cajon-ink">{availableLessons(ready.length)}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href={`/courses/${course.id}/units/${first.id}`} transitionTypes={["nav-forward"]} className="btn btn-sello">Empezar</Link>
              <ExportToDeska courseId={course.id} />
            </div>
          </> : !generating && <p role="status" className="mt-5 text-cajon-ink">No pudimos generar un curso sobre este tema</p>}
        </div>
        <div aria-hidden="true" className="hidden justify-self-end lg:block">
          <div className="rounded-md border-2 border-cajon-ink-muted/50 p-1.5">
            <div className="px px-placa ficha flex w-52 flex-col items-center px-4 pt-4 pb-3 text-center">
              <span className="dato text-[3.2rem] leading-none font-bold tracking-tight text-ink">{callNumber(course.topic)}</span>
              <span className="dato mt-3 w-full border-t-2 border-sello pt-2 text-ink-muted">Lecturas</span>
            </div>
          </div>
          <div className="mx-auto mt-5 h-3.5 w-28 rounded-b-full border-2 border-t-0 border-cajon-ink-muted/50" />
        </div>
      </header>
      {(first || generating) && <div className="mt-12 @container">
        <div className={`grid gap-10 ${generating ? "@4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:gap-12" : ""}`}>
          <section aria-labelledby="index-heading">
            <h2 id="index-heading" className="heading text-2xl">Fichas del curso</h2>
            <div className="mt-4">
              {first ? <CourseIndex courseId={course.id} topic={course.topic} units={course.units} />
                : <p className="rounded-lg border-2 border-dashed border-line-strong p-6 text-ink-muted">Las fichas aparecerán aquí en cuanto estén listas.</p>}
            </div>
          </section>
          {generating && <aside className="@4xl:sticky @4xl:top-24 @4xl:self-start"><GenerationProgress course={course} /></aside>}
        </div>
      </div>}
    </>
  );
}
