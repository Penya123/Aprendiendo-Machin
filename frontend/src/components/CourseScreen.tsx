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
import { AlertIcon, ArrowRightIcon } from "./Icons";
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

      <nav aria-label="Ruta de navegación" className="rotulo">
        <Link href="/" className="hover:text-brand hover:underline">
          Inicio
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">Curso</span>
      </nav>

      <header className="mt-8 max-w-4xl">
        <p className="rotulo text-accent">
          Minicurso
          <span className="rombo" aria-hidden="true" />
          {LEVEL_LABEL[course.level]}
          <span className="rombo" aria-hidden="true" />
          {course.lessonCount} lecciones
        </p>
        <h1 className="titular mt-4 text-[clamp(2.3rem,1.5rem+3vw,4rem)]">{course.title ?? course.topic}</h1>
        {course.summary ? (
          <p className="mt-5 max-w-[38em] font-serif text-[1.2rem] leading-snug text-ink-muted">{course.summary}</p>
        ) : (
          <p className="mt-5 max-w-[38em] font-serif text-[1.2rem] leading-snug text-ink-muted">
            Tema: <span className="text-ink">«{course.topic}»</span>. Los agentes están armando el plan del curso.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <StatusBadge status={course.status} label={`Curso ${COURSE_STATUS_LABEL[course.status].toLowerCase()}`} />
          {firstOpen && (
            <Link
              href={`/courses/${course.id}/units/${firstOpen.id}`}
              className="btn btn-tinta"
            >
              Empezar lección {firstOpen.position}
              <ArrowRightIcon />
            </Link>
          )}
        </div>
      </header>

      {course.status === "failed" && (
        <div role="alert" className="mt-8 flex items-start gap-2 border-s-2 border-danger bg-danger-soft p-4 text-danger">
          <AlertIcon className="mt-1 shrink-0" />
          <div>
            <p className="font-semibold">No se pudo generar el curso.</p>
            {course.error && <p className="mt-1 text-sm">{course.error}</p>}
            <Link href="/" className="mt-2 inline-block text-sm font-semibold underline">
              Probar con otro tema
            </Link>
          </div>
        </div>
      )}
      {course.status === "partial" && (
        <p className="mt-8 flex items-start gap-2 border-s-2 border-warning bg-warning-soft p-4 text-sm text-warning">
          <AlertIcon className="mt-0.5 shrink-0" />
          Algunas lecciones quedaron pendientes de revisión. Puedes estudiar las que están listas.
        </p>
      )}

      <div className="mt-12 @container">
        <div className="grid gap-10 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section aria-labelledby="index-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="index-heading" className="titular text-[2rem]">
                Índice
              </h2>
              {course.units.length > 0 && <p className="rotulo">{course.units.length} lecciones</p>}
            </div>
            <hr className="regla mt-3" />
            <div className="mt-5">
              {course.units.length > 0 ? (
                <CourseIndex courseId={course.id} units={course.units} />
              ) : (
                <p className="border border-dashed border-line-strong bg-surface/60 p-6 font-serif text-lg text-ink-muted">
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
