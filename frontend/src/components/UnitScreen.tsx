"use client";

import Link from "next/link";
import { type ReactNode, use } from "react";
import { api } from "@/lib/api-client";
import type { CourseResponse, CreateQuizAttemptResponse, UnitResponse } from "@/lib/contracts";
import { toRoman } from "@/lib/roman";
import { isInProgress } from "@/lib/status";
import { usePolledResource } from "@/lib/use-polled-resource";
import { CitationList } from "./CitationList";
import { canOpenUnit } from "./CourseIndex";
import { ErrorState } from "./ErrorState";
import { ExerciseCard } from "./ExerciseCard";
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon } from "./Icons";
import { Markdown } from "./Markdown";
import { QuizForm } from "./QuizForm";
import { ReinforcementCard } from "./ReinforcementCard";
import { UnitSkeleton } from "./Skeletons";
import { SourceList } from "./SourceList";
import { Spinner } from "./Spinner";

const unitNeedsPolling = (unit: UnitResponse) =>
  isInProgress(unit.status) || unit.reinforcements.some((r) => isInProgress(r.status));

const courseNeedsPolling = (course: CourseResponse) =>
  isInProgress(course.status) || course.units.some((u) => isInProgress(u.status));

export function UnitScreen({ params }: { params: Promise<{ courseId: string; unitId: string }> }) {
  const { courseId, unitId } = use(params);
  const unitResource = usePolledResource(() => api.getUnit(unitId), unitNeedsPolling);
  const { data: course } = usePolledResource(() => api.getCourse(courseId), courseNeedsPolling, 4000);
  const { data: unit, error, refresh, setData } = unitResource;

  if (error && !unit) return <ErrorState error={error} onRetry={refresh} />;
  if (!unit) return <UnitSkeleton />;

  const total = course?.units.length || course?.lessonCount;
  const prev = course?.units.find((u) => u.position === unit.position - 1);
  const next = course?.units.find((u) => u.position === unit.position + 1);
  const readable = unit.status === "ready" || unit.status === "needs_review";
  const sourceRefs = unit.sources.map((s) => s.ref);

  function handleGraded(response: CreateQuizAttemptResponse) {
    setData((current) => {
      if (!current) return current;
      // Una práctica por objetivo fallado: reemplazar por id o agregar.
      const byId = new Map(current.reinforcements.map((r) => [r.id, r]));
      response.reinforcements.forEach((r) => byId.set(r.id, r));
      // latestResult junta la última respuesta a cada pregunta.
      const merged = new Map(current.latestResult?.results.map((r) => [r.questionId, r]));
      response.results.forEach((r) => merged.set(r.questionId, r));
      const results = [...merged.values()];
      return {
        ...current,
        latestResult: { score: { correct: results.filter((r) => r.isCorrect).length, total: results.length }, results },
        reinforcements: [...byId.values()],
      };
    });
    // Reanuda el sondeo para ver cuándo la práctica queda lista.
    refresh();
  }

  return (
    <>
      <nav aria-label="Ruta de navegación" className="rotulo">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="hover:text-brand hover:underline">
              Inicio
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="min-w-0 max-w-[40ch]">
            <Link href={`/courses/${courseId}`} className="block truncate hover:text-brand hover:underline">
              {course?.title ?? course?.topic ?? "Curso"}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">Lección {unit.position}</li>
        </ol>
      </nav>

      <header className="mt-8 grid max-w-4xl grid-cols-[auto_minmax(0,1fr)] gap-x-6">
        <span aria-hidden="true" className="gotica row-span-2 hidden text-[clamp(4.5rem,3rem+5vw,7.5rem)] text-brand sm:block">
          {toRoman(unit.position)}
        </span>
        <div className="col-span-2 sm:col-span-1">
          <p className="rotulo text-accent">
            <span className="visually-hidden">
              Lección {unit.position}
              {total ? ` de ${total}` : ""}
            </span>
            <span aria-hidden="true">
              Lección {toRoman(unit.position)}
              {total ? ` de ${toRoman(total)}` : ""}
            </span>
          </p>
          <h1 className="titular mt-3 text-[clamp(2.1rem,1.4rem+2.6vw,3.5rem)]">{unit.title}</h1>
        </div>
        <p className="col-span-2 mt-6 border-s-2 border-brand bg-surface/70 px-4 py-3 font-serif text-[1.1rem] leading-snug text-ink sm:col-span-1 sm:col-start-2">
          <span className="rotulo me-2 text-brand">Objetivo</span>
          {unit.objective}
        </p>
      </header>

      {!readable ? (
        <UnitPending unit={unit} courseId={courseId} />
      ) : (
        <div className="mt-12 @container">
          {unit.status === "needs_review" && (
            <p className="mb-8 flex max-w-3xl items-start gap-2 border-s-2 border-warning bg-warning-soft p-4 text-sm text-warning">
              <AlertIcon className="mt-0.5 shrink-0" />
              Algunas afirmaciones de esta lección no quedaron respaldadas tras la revisión automática. Contrasta con
              las fuentes antes de confiar en ellas.
            </p>
          )}

          <div className="grid gap-10 @5xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 space-y-16">
              {unit.lessonMarkdown && (
                <Section id="leccion" title="Lección">
                  <Markdown sourceRefs={sourceRefs} className="capitular">
                    {unit.lessonMarkdown}
                  </Markdown>
                </Section>
              )}

              {unit.exampleMarkdown && (
                <Section id="ejemplo" title="Ejemplo trabajado">
                  <Markdown sourceRefs={sourceRefs}>{unit.exampleMarkdown}</Markdown>
                </Section>
              )}

              {unit.exercise && (
                <Section id="ejercicio" title="Ejercicio">
                  <ExerciseCard exercise={unit.exercise} sourceRefs={sourceRefs} />
                </Section>
              )}

              {unit.citations.length > 0 && (
                <Section
                  id="respaldo"
                  title="Afirmaciones y su respaldo"
                  description="Cada afirmación clave de la lección enlaza al fragmento de la fuente que la sostiene."
                >
                  <CitationList citations={unit.citations} sources={unit.sources} />
                </Section>
              )}

              {unit.questions.length > 0 && (
                <Section
                  id="quiz"
                  title="Comprueba lo que aprendiste"
                  description="Si fallas una pregunta, el agente preparará una práctica enfocada en ese objetivo."
                >
                  <QuizForm
                    key={unit.id}
                    unitId={unit.id}
                    questions={unit.questions}
                    latestResult={unit.latestResult}
                    sourceRefs={sourceRefs}
                    onGraded={handleGraded}
                  />
                </Section>
              )}

              {unit.reinforcements.length > 0 && (
                <Section id="refuerzo" title="Tu práctica de refuerzo">
                  <div className="space-y-6">
                    {unit.reinforcements.map((r) => (
                      <ReinforcementCard key={r.id} reinforcement={r} sourceRefs={sourceRefs} />
                    ))}
                  </div>
                </Section>
              )}

              <nav aria-label="Lecciones" className="flex flex-wrap justify-between gap-3 border-t border-line-strong pt-8">
                {prev && canOpenUnit(prev) ? (
                  <Link
                    href={`/courses/${courseId}/units/${prev.id}`}
                    className="hoja group inline-flex items-center gap-3 px-4 py-3 text-ink"
                  >
                    <ArrowLeftIcon className="transition-[translate] group-hover:-translate-x-1" />
                    <span>
                      <span className="rotulo block">Anterior</span>
                      {prev.title}
                    </span>
                  </Link>
                ) : (
                  <span />
                )}
                {next &&
                  (canOpenUnit(next) ? (
                    <Link
                      href={`/courses/${courseId}/units/${next.id}`}
                      className="btn btn-tinta ms-auto py-3 text-end"
                    >
                      <span>
                        <span className="rotulo block text-current opacity-75">Siguiente</span>
                        {next.title}
                      </span>
                      <ArrowRightIcon />
                    </Link>
                  ) : (
                    <p className="ms-auto inline-flex items-center gap-2 text-sm text-ink-muted">
                      <Spinner label="Generando siguiente lección" />
                      La lección {next.position} se está generando…
                    </p>
                  ))}
              </nav>
            </div>

            <aside aria-labelledby="fuentes-heading" className="@5xl:sticky @5xl:top-6 @5xl:self-start">
              <p className="rotulo">Investigador</p>
              <h2 id="fuentes-heading" className="titular mt-2 text-[1.8rem]">
                Fuentes
              </h2>
              <hr className="regla mt-3" />
              <p className="mt-3 mb-4 font-serif text-ink-muted">Encontradas por el Investigador para esta lección.</p>
              <SourceList sources={unit.sources} />
            </aside>
          </div>
        </div>
      )}
    </>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-6">
      <h2 id={`${id}-heading`} className="titular text-[clamp(1.8rem,1.5rem+1vw,2.3rem)]">
        {title}
      </h2>
      <hr className="regla mt-3" />
      {description && <p className="mt-3 font-serif text-[1.05rem] text-ink-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function UnitPending({ unit, courseId }: { unit: UnitResponse; courseId: string }) {
  if (unit.status === "failed") {
    return (
      <div role="alert" className="mt-10 max-w-3xl border-s-2 border-danger bg-danger-soft p-5 text-danger">
        <p className="flex items-center gap-2 font-semibold">
          <AlertIcon />
          No se pudo generar esta lección.
        </p>
        <Link href={`/courses/${courseId}`} className="mt-3 inline-block text-sm font-semibold underline">
          Volver al índice del curso
        </Link>
      </div>
    );
  }
  return (
    <div className="hoja mt-10 max-w-3xl p-6">
      <p role="status" className="flex items-center gap-3 font-serif text-lg text-ink">
        <Spinner label="Generando lección" />
        {unit.status === "queued"
          ? "Esta lección está en cola. Se abrirá sola en cuanto esté lista."
          : "Los agentes están investigando, redactando y revisando esta lección…"}
      </p>
      <progress className="progress-bar mt-4" aria-label="Generando lección" />
    </div>
  );
}
