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

      <nav aria-label="Ruta de navegación" className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-brand hover:underline">
          Inicio
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">Curso</span>
      </nav>

      <header className="mt-4 max-w-3xl">
        <p className="text-sm font-medium tracking-wide text-accent uppercase">
          Minicurso · {LEVEL_LABEL[course.level]} · {course.lessonCount} lecciones
        </p>
        <h1 className="mt-2 font-serif text-[clamp(1.85rem,1.3rem+2vw,2.75rem)] leading-tight font-semibold">
          {course.title ?? course.topic}
        </h1>
        {course.summary ? (
          <p className="mt-3 text-lg text-ink-muted">{course.summary}</p>
        ) : (
          <p className="mt-3 text-lg text-ink-muted">
            Tema: <span className="text-ink">«{course.topic}»</span>. Los agentes están armando el plan del curso.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <StatusBadge status={course.status} label={`Curso ${COURSE_STATUS_LABEL[course.status].toLowerCase()}`} />
          {firstOpen && (
            <Link
              href={`/courses/${course.id}/units/${firstOpen.id}`}
              className="inline-flex items-center gap-2 rounded-lg border border-transparent bg-brand px-4 py-2 font-semibold text-brand-ink hover:bg-brand-hover"
            >
              Empezar lección {firstOpen.position}
              <ArrowRightIcon />
            </Link>
          )}
        </div>
      </header>

      {course.status === "failed" && (
        <div role="alert" className="mt-6 flex items-start gap-2 rounded-xl bg-danger-soft p-4 text-danger">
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
        <p className="mt-6 flex items-start gap-2 rounded-xl bg-warning-soft p-4 text-sm text-warning">
          <AlertIcon className="mt-0.5 shrink-0" />
          Algunas lecciones quedaron pendientes de revisión. Puedes estudiar las que están listas.
        </p>
      )}

      <div className="mt-8 @container">
        <div className="grid gap-8 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section aria-labelledby="index-heading">
            <h2 id="index-heading" className="font-serif text-xl font-semibold">
              Índice
            </h2>
            <div className="mt-4">
              {course.units.length > 0 ? (
                <CourseIndex courseId={course.id} units={course.units} />
              ) : (
                <p className="rounded-xl border border-dashed border-line bg-surface/60 p-6 text-ink-muted">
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
