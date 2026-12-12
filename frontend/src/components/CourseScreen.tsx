"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { callNumber } from "@/lib/call-number";
import type { CourseResponse, UnitSummary } from "@/lib/contracts";
import { rememberCourse } from "@/lib/recent-courses";
import { COURSE_STATUS_LABEL, LEVEL_LABEL, isInProgress } from "@/lib/status";
import { usePolledResource } from "@/lib/use-polled-resource";
import { CourseIndex, canOpenUnit } from "./CourseIndex";
import { ErrorState } from "./ErrorState";
import { ExportToDeska } from "./ExportToDeska";
import { ReconnectNotice } from "./ReconnectNotice";
import { GenerationProgress } from "./GenerationProgress";
import { AlertIcon, ChevronLeftIcon } from "./Icons";
import { CourseSkeleton } from "./Skeletons";
import { StatusBadge } from "./StatusBadge";

/** Manda el estado del curso: una vez cerrado no queda trabajo, aunque una lección no se generara. */
const stillGenerating = (course: CourseResponse) => isInProgress(course.status);

export function CourseScreen({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { data: course, error, refresh } = usePolledResource(() => api.getCourse(courseId), stillGenerating);
  const announcement = useReadyAnnouncements(course);

  useEffect(() => {
    if (course) rememberCourse({ id: course.id, topic: course.topic });
  }, [course?.id, course?.topic]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !course) return <ErrorState error={error} onRetry={refresh} />;
  if (!course) return <CourseSkeleton />;

  const ready = course.units.filter(canOpenUnit);
  const firstOpen = ready[0];
  const generating = stillGenerating(course);
  const pendingUnits = generating ? course.units.filter((u) => !canOpenUnit(u)).length : 0;

  return (
    <>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>

      <ReconnectNotice error={error} />

      <nav aria-label="Ruta de navegación" className="meta">
        <Link href="/" transitionTypes={["nav-back"]} className="inline-flex min-h-11 items-center gap-1 hover:text-sello">
          <ChevronLeftIcon />
          Nuevo curso
        </Link>
      </nav>

      {/* Frente del cajón: el portaetiquetas con la clasificación, el título y el resumen */}
      <header className="cajon mt-3 grid gap-8 px-5 py-7 sm:px-9 sm:py-9 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-center">
        <div className="min-w-0">
        <h1 className="heading max-w-[22ch] text-[clamp(2.1rem,1.4rem+2.8vw,3.5rem)] leading-[1.06] text-cajon-ink">
          {course.title ?? course.topic}
        </h1>
        {course.summary ? (
          <p className="mt-4 max-w-[60ch] font-serif text-[1.15rem] leading-relaxed text-cajon-ink/90">{course.summary}</p>
        ) : (
          <p className="mt-4 max-w-[60ch] font-serif text-[1.15rem] leading-relaxed text-cajon-ink-muted">
            Estamos armando el plan del curso sobre «{course.topic}». Las fichas aparecerán aquí en cuanto estén listas.
          </p>
        )}
        <p className="dato mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-cajon-ink-muted">
          <span>
            {LEVEL_LABEL[course.level]}{course.units.length > 0 && ` · ${course.units.length} ${course.units.length === 1 ? "lección" : "lecciones"}`}
          </span>
          {course.status !== "ready" && (
            <span className="text-cajon-ink">
              <StatusBadge status={course.status} label={`Curso ${COURSE_STATUS_LABEL[course.status].toLowerCase()}`} />
            </span>
          )}
        </p>
        {firstOpen &&
          (pendingUnits > 0 ? (
            <>
              <StartWhileWaiting courseId={course.id} unit={firstOpen} pendingUnits={pendingUnits} />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <ExportToDeska courseId={course.id} ready={ready.length} total={course.units.length} />
              </div>
            </>
          ) : (
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <StartLink courseId={course.id} unit={firstOpen} />
              <ExportToDeska courseId={course.id} ready={ready.length} total={course.units.length} />
            </div>
          ))}
        </div>

        {/* Portaetiquetas del cajón: la clasificación del curso y el rango de sus fichas */}
        <div aria-hidden="true" className="hidden justify-self-end lg:block">
          <div className="rounded-md border-2 border-cajon-ink-muted/50 p-1.5">
            <div className="px px-placa ficha flex w-52 flex-col items-center px-4 pt-4 pb-3 text-center">
              <span className="dato text-[3.2rem] leading-none font-bold tracking-tight text-ink">
                {callNumber(course.topic)}
              </span>
              <span className="dato mt-3 w-full border-t-2 border-sello pt-2 text-ink-muted">
                {course.units.length > 0
                  ? `${callNumber(course.topic, 1)} a ${callNumber(course.topic, course.units.length)}`
                  : "Sin fichas aún"}
              </span>
            </div>
          </div>
          {/* Tirador del cajón */}
          <div className="mx-auto mt-5 h-3.5 w-28 rounded-b-full border-2 border-t-0 border-cajon-ink-muted/50" />
        </div>
      </header>

      {course.status === "failed" && (
        <div role="alert" className="mt-8 flex max-w-3xl items-start gap-3 rounded-lg border border-danger/40 bg-danger-soft p-4 text-danger">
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
        <p className="mt-8 flex max-w-3xl items-start gap-3 rounded-lg border border-warning/40 bg-warning-soft p-4 text-warning">
          <AlertIcon className="mt-1 shrink-0" />
          <span>
            El curso terminó antes de cubrir todo el índice. Puedes estudiar las lecciones que están listas.
            {course.error && <span className="mt-1 block text-sm">{course.error}</span>}
          </span>
        </p>
      )}

      <div className="mt-12 @container">
        <div className="grid gap-10 @4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:gap-12">
          <section aria-labelledby="index-heading">
            <h2 id="index-heading" className="heading text-2xl">
              Fichas del curso
            </h2>
            <div className="mt-4">
              {ready.length > 0 ? (
                <CourseIndex courseId={course.id} topic={course.topic} units={course.units} />
              ) : (
                <p className="rounded-lg border-2 border-dashed border-line-strong p-6 text-ink-muted">
                  {generating
                    ? "Las fichas aparecerán aquí en cuanto el Revisor apruebe cada lección."
                    : "No hay lecciones aprobadas disponibles."}
                </p>
              )}
            </div>
          </section>

          {(generating || (course.events?.length ?? 0) > 0) && (
            <aside className="@4xl:sticky @4xl:top-24 @4xl:self-start">
              <GenerationProgress course={course} />
            </aside>
          )}
        </div>
      </div>
    </>
  );
}

function StartLink({ courseId, unit, className = "" }: { courseId: string; unit: UnitSummary; className?: string }) {
  return (
    <Link
      href={`/courses/${courseId}/units/${unit.id}`}
      transitionTypes={["nav-forward"]}
      className={`btn btn-sello ${className}`}
    >
      Empezar la lección {unit.position}
    </Link>
  );
}

/**
 * Aviso mientras se generan las demás lecciones: ya hay una lista y no hace falta esperar.
 * Incluye el botón de empezar, que al terminar el curso vuelve a quedar solo.
 */
function StartWhileWaiting({ courseId, unit, pendingUnits }: { courseId: string; unit: UnitSummary; pendingUnits: number }) {
  return (
    <div className="ficha sube mt-7 max-w-[38rem] overflow-hidden text-ink">
      <p className="ficha-cabecera heading px-5 pt-4 pb-3 text-xl">La lección {unit.position} ya está lista</p>
      <div className="flex flex-col gap-4 px-5 pt-4 pb-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p className="text-ink-muted">
          Puedes ir empezándola mientras preparamos{" "}
          {pendingUnits === 1 ? "la lección que falta" : `las ${pendingUnits} lecciones que faltan`}.
        </p>
        <StartLink courseId={courseId} unit={unit} className="shrink-0" />
      </div>
    </div>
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
      const isFirst = fresh.length === ready.length;
      const waiting = course.units.some((u) => isInProgress(u.status));
      setMessage(
        fresh.map((u) => `Lección ${u.position} lista: ${u.title}.`).join(" ") +
          (isFirst && waiting ? " Puedes ir empezándola mientras preparamos las demás." : ""),
      );
    }
  }, [course]);

  return message;
}
