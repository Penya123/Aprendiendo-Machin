"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import type { CourseResponse } from "@/lib/contracts";
import { rememberCourse } from "@/lib/recent-courses";
import { COURSE_STATUS_LABEL, LEVEL_LABEL, isInProgress } from "@/lib/status";
import { usePolledResource } from "@/lib/use-polled-resource";
import { CourseIndex, canOpenUnit } from "./CourseIndex";
import { ErrorState } from "./ErrorState";
import { GenerationProgress } from "./GenerationProgress";
import { AlertIcon, ChevronLeftIcon } from "./Icons";
import { CourseSkeleton } from "./Skeletons";
import { StatusBadge } from "./StatusBadge";

const stillGenerating = (course: CourseResponse) =>
  isInProgress(course.status) || course.units.some((u) => isInProgress(u.status));

export function CourseScreen({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { data: course, error, refresh } = usePolledResource(() => api.getCourse(courseId), stillGenerating);
  const announcement = useReadyAnnouncements(course);

  useEffect(() => {
    if (course) rememberCourse({ id: course.id, topic: course.topic });
  }, [course?.id, course?.topic]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !course) return <ErrorState error={error} onRetry={refresh} />;
  if (!course) return <CourseSkeleton />;

  const firstOpen = course.units.find(canOpenUnit);
  const generating = stillGenerating(course);

  return (
    <>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>

      <nav aria-label="Ruta de navegación" className="meta">
        <Link href="/" className="inline-flex items-center gap-1 hover:text-brand">
          <ChevronLeftIcon />
          Todos los cursos
        </Link>
      </nav>

      <header className="mt-6 max-w-3xl">
        <h1 className="heading text-[clamp(2rem,1.4rem+2.4vw,3.1rem)] leading-[1.1]">{course.title ?? course.topic}</h1>
        <p className="meta mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>
            {LEVEL_LABEL[course.level]}, {course.lessonCount} lecciones
          </span>
          {course.status !== "ready" && (
            <StatusBadge status={course.status} label={`Curso ${COURSE_STATUS_LABEL[course.status].toLowerCase()}`} />
          )}
        </p>
        {course.summary ? (
          <p className="mt-5 max-w-[60ch] font-serif text-[1.15rem] leading-relaxed text-ink">{course.summary}</p>
        ) : (
          <p className="mt-5 max-w-[60ch] font-serif text-[1.15rem] leading-relaxed text-ink-muted">
            Estamos armando el plan del curso sobre «{course.topic}». Las lecciones aparecerán aquí en cuanto estén listas.
          </p>
        )}
        {firstOpen && (
          <Link href={`/courses/${course.id}/units/${firstOpen.id}`} className="btn btn-primary mt-7">
            Empezar la lección {firstOpen.position}
          </Link>
        )}
      </header>

      {course.status === "failed" && (
        <div role="alert" className="mt-8 flex max-w-3xl items-start gap-3 rounded-lg bg-danger-soft p-4 text-danger">
          <AlertIcon className="mt-1 shrink-0" />
          <div>
            <p className="font-bold">No se pudo generar el curso.</p>
            {course.error && <p className="mt-1 text-sm">{course.error}</p>}
            <Link href="/" className="mt-2 inline-block text-sm font-bold underline">
              Probar con otro tema
            </Link>
          </div>
        </div>
      )}
      {course.status === "partial" && (
        <p className="mt-8 flex max-w-3xl items-start gap-3 rounded-lg bg-warning-soft p-4 text-warning">
          <AlertIcon className="mt-1 shrink-0" />
          Algunas lecciones quedaron pendientes de revisión. Puedes estudiar las que están listas.
        </p>
      )}

      <div className="mt-12 @container">
        <div className="grid gap-10 @4xl:grid-cols-[minmax(0,1fr)_21rem] @4xl:gap-14">
          <section aria-labelledby="index-heading">
            <h2 id="index-heading" className="heading text-xl">
              Lecciones
            </h2>
            <div className="mt-5">
              {course.units.length > 0 ? (
                <CourseIndex courseId={course.id} units={course.units} />
              ) : (
                <p className="rounded-lg border border-dashed border-line-strong p-6 text-ink-muted">
                  El índice aparecerá aquí en cuanto el Diseñador lo guarde.
                </p>
              )}
            </div>
          </section>

          {(generating || (course.events?.length ?? 0) > 0) && (
            <aside className="@4xl:sticky @4xl:top-6 @4xl:self-start">
              <GenerationProgress course={course} />
            </aside>
          )}
        </div>
      </div>
    </>
  );
}

/** Anuncia por el live region cada lección que pasa a estar lista. */
function useReadyAnnouncements(course: CourseResponse | null) {
  const seen = useRef<Set<string> | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!course) return;
    const ready = course.units.filter(canOpenUnit);
    if (seen.current === null) {
      seen.current = new Set(ready.map((u) => u.id));
      return;
    }
    const fresh = ready.filter((u) => !seen.current?.has(u.id));
    fresh.forEach((u) => seen.current?.add(u.id));
    if (fresh.length > 0) {
      setMessage(fresh.map((u) => `Lección ${u.position} lista: ${u.title}.`).join(" "));
    }
  }, [course]);

  return message;
}
