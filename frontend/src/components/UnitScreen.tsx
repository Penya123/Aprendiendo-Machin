"use client";

import Link from "next/link";
import { type ReactNode, use } from "react";
import { api } from "@/lib/api-client";
import type { CourseResponse, CreateQuizAttemptResponse, UnitResponse } from "@/lib/contracts";
import { isInProgress } from "@/lib/status";
import { usePolledResource } from "@/lib/use-polled-resource";
import { CitationList } from "./CitationList";
import { canOpenUnit } from "./CourseIndex";
import { ErrorState } from "./ErrorState";
import { ExerciseCard } from "./ExerciseCard";
import { AlertIcon, ChevronLeftIcon, ChevronRightIcon } from "./Icons";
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

  const sections = [
    unit.lessonMarkdown && { id: "leccion", title: "Lección" },
    unit.exampleMarkdown && { id: "ejemplo", title: "Ejemplo resuelto" },
    unit.exercise && { id: "ejercicio", title: "Ejercicio" },
    unit.citations.length > 0 && { id: "respaldo", title: "De dónde sale cada afirmación" },
    unit.questions.length > 0 && { id: "quiz", title: "Quiz" },
    unit.reinforcements.length > 0 && { id: "refuerzo", title: "Práctica de refuerzo" },
  ].filter((x): x is { id: string; title: string } => Boolean(x));

  return (
    <>
      <nav aria-label="Ruta de navegación" className="meta">
        <Link href={`/courses/${courseId}`} className="inline-flex max-w-full items-center gap-1 hover:text-brand">
          <ChevronLeftIcon className="shrink-0" />
          <span className="truncate">{course?.title ?? course?.topic ?? "Volver al curso"}</span>
        </Link>
      </nav>

      <header className="mt-6 max-w-3xl">
        <p className="meta">
          Lección {unit.position}
          {total ? ` de ${total}` : ""}
        </p>
        <h1 className="heading mt-2 text-[clamp(2rem,1.4rem+2.4vw,3.1rem)] leading-[1.1]">{unit.title}</h1>
        <p className="mt-5 max-w-[60ch] font-serif text-[1.2rem] leading-relaxed text-ink">
          {startsWithInfinitive(unit.objective) ? (
            <>
              <span className="text-ink-muted">Al terminar podrás </span>
              <span className="marca marca-anim">{lowerFirst(unit.objective)}</span>
            </>
          ) : (
            <>
              <span className="text-ink-muted">Objetivo: </span>
              <span className="marca marca-anim">{unit.objective}</span>
            </>
          )}
        </p>
      </header>

      {!readable ? (
        <UnitPending unit={unit} courseId={courseId} />
      ) : (
        <div className="mt-10 @container">
          {unit.status === "needs_review" && (
            <p className="mb-8 flex max-w-3xl items-start gap-3 rounded-lg bg-warning-soft p-4 text-warning">
              <AlertIcon className="mt-1 shrink-0" />
              Algunas afirmaciones de esta lección no quedaron respaldadas tras la revisión automática. Contrasta con
              las fuentes antes de confiar en ellas.
            </p>
          )}

          <div className="grid gap-12 @5xl:grid-cols-[minmax(0,1fr)_19rem] @5xl:gap-16">
            <div className="min-w-0 space-y-14">
              {unit.lessonMarkdown && (
                <Section id="leccion" title="Lección" hideTitle>
                  <Markdown sourceRefs={sourceRefs}>{unit.lessonMarkdown}</Markdown>
                </Section>
              )}

              {unit.exampleMarkdown && (
                <Section id="ejemplo" title="Ejemplo resuelto">
                  <Markdown sourceRefs={sourceRefs}>{unit.exampleMarkdown}</Markdown>
                </Section>
              )}

              {unit.exercise && (
                <Section id="ejercicio" title="Ejercicio" description="Inténtalo antes de abrir las pistas.">
                  <ExerciseCard exercise={unit.exercise} sourceRefs={sourceRefs} />
                </Section>
              )}

              {unit.citations.length > 0 && (
                <Section
                  id="respaldo"
                  title="De dónde sale cada afirmación"
                  description="Las ideas clave de la lección y el fragmento de la fuente que las respalda."
                >
                  <CitationList citations={unit.citations} sources={unit.sources} />
                </Section>
              )}

              {unit.questions.length > 0 && (
                <Section
                  id="quiz"
                  title="Quiz"
                  description="Si fallas una pregunta, el agente prepara una práctica sobre ese punto."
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
                <Section id="refuerzo" title="Práctica de refuerzo">
                  <div className="space-y-6">
                    {unit.reinforcements.map((r) => (
                      <ReinforcementCard key={r.id} reinforcement={r} sourceRefs={sourceRefs} />
                    ))}
                  </div>
                </Section>
              )}

              <nav aria-label="Otras lecciones" className="grid gap-3 border-t border-line pt-8 sm:grid-cols-2">
                {prev && canOpenUnit(prev) ? (
                  <Link
                    href={`/courses/${courseId}/units/${prev.id}`}
                    className="group flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 transition-colors hover:border-brand"
                  >
                    <ChevronLeftIcon className="shrink-0 text-ink-muted group-hover:text-brand" />
                    <span className="min-w-0">
                      <span className="meta block">Anterior</span>
                      <span className="font-bold text-ink group-hover:text-brand">{prev.title}</span>
                    </span>
                  </Link>
                ) : (
                  <span className="hidden sm:block" />
                )}
                {next &&
                  (canOpenUnit(next) ? (
                    <Link
                      href={`/courses/${courseId}/units/${next.id}`}
                      className="group flex items-center justify-end gap-3 rounded-lg bg-brand px-4 py-3 text-end text-brand-ink transition-colors hover:bg-brand-hover"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm opacity-80">Siguiente</span>
                        <span className="font-bold">{next.title}</span>
                      </span>
                      <ChevronRightIcon className="shrink-0" />
                    </Link>
                  ) : (
                    <p className="flex items-center gap-2 text-ink-muted sm:justify-end">
                      <Spinner label="Generando siguiente lección" />
                      La lección {next.position} se está generando…
                    </p>
                  ))}
              </nav>
            </div>

            <aside className="space-y-10 @5xl:sticky @5xl:top-6 @5xl:max-h-[calc(100dvh-3rem)] @5xl:self-start @5xl:overflow-y-auto @5xl:pe-1">
              <nav aria-labelledby="toc-heading" className="hidden @5xl:block">
                <h2 id="toc-heading" className="text-sm font-bold text-ink">
                  En esta lección
                </h2>
                <ul className="mt-3 space-y-1 border-s border-line">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="-ms-px block border-s-2 border-transparent py-1 ps-3 text-ink-muted transition-colors hover:border-brand hover:text-brand"
                      >
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              <section aria-labelledby="fuentes-heading">
                <h2 id="fuentes-heading" className="heading text-xl">
                  Fuentes
                </h2>
                <p className="meta mt-1.5 mb-4">Las encontró el Investigador para esta lección.</p>
                <SourceList sources={unit.sources} />
              </section>
            </aside>
          </div>
        </div>
      )}
    </>
  );
}

// Los objetivos suelen empezar con un verbo en infinitivo («Explicar…»); así se leen como frase.
const startsWithInfinitive = (text: string) => /^\p{L}+(ar|er|ir)\b/iu.test(text.trim());
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase("es") + text.slice(1);

function Section({
  id,
  title,
  description,
  hideTitle = false,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  hideTitle?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-6">
      <h2 id={`${id}-heading`} className={hideTitle ? "visually-hidden" : "heading text-[1.6rem]"}>
        {title}
      </h2>
      {description && <p className="mt-2 text-ink-muted">{description}</p>}
      <div className={hideTitle ? "" : "mt-5"}>{children}</div>
    </section>
  );
}

function UnitPending({ unit, courseId }: { unit: UnitResponse; courseId: string }) {
  if (unit.status === "failed") {
    return (
      <div role="alert" className="mt-10 max-w-3xl rounded-lg bg-danger-soft p-5 text-danger">
        <p className="flex items-center gap-2 font-bold">
          <AlertIcon />
          No se pudo generar esta lección.
        </p>
        <Link href={`/courses/${courseId}`} className="mt-3 inline-block text-sm font-bold underline">
          Volver al índice del curso
        </Link>
      </div>
    );
  }
  return (
    <div className="panel mt-10 max-w-3xl p-6">
      <p role="status" className="flex items-center gap-3 text-lg text-ink">
        <Spinner label="Generando lección" />
        {unit.status === "queued"
          ? "Esta lección está en cola. Se abrirá sola en cuanto esté lista."
          : "Los agentes están investigando, redactando y revisando esta lección…"}
      </p>
      <progress className="progress-bar mt-4" aria-label="Generando lección" />
    </div>
  );
}
