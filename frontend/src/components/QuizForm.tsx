"use client";

import { type FormEvent, useId, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import type { CreateQuizAttemptResponse, Question, QuizResult } from "@/lib/contracts";
import { useUserInvalidSync } from "@/lib/use-user-invalid-sync";
import { AlertIcon, ArrowRightIcon, CheckIcon, TargetIcon, XIcon } from "./Icons";
import { InlineMarkdown } from "./InlineMarkdown";
import { Spinner } from "./Spinner";

interface QuizFormProps {
  unitId: string;
  questions: Question[];
  /** latestResult de la unidad: la última respuesta a cada pregunta, para conservarla al recargar. */
  latestResult: QuizResult | null;
  /** Refs de las fuentes de la unidad, para enlazar las marcas [S1] de enunciados y explicaciones. */
  sourceRefs?: readonly string[];
  onGraded: (response: CreateQuizAttemptResponse) => void;
}

const selectionsFrom = (result: QuizResult | null) =>
  Object.fromEntries((result?.results ?? []).map((r) => [r.questionId, r.selectedOptionId]));

export function QuizForm({ unitId, questions, latestResult, sourceRefs = [], onGraded }: QuizFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<QuizResult | null>(latestResult);
  const [selections, setSelections] = useState<Record<string, string>>(() => selectionsFrom(latestResult));
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const baseId = useId();

  useUserInvalidSync(formRef);

  const graded = result !== null;
  const resultsById = new Map(result?.results.map((r) => [r.questionId, r]));
  // Un objetivo fallado por pregunta incorrecta; cada uno tiene su práctica.
  const failedObjectives = [
    ...new Set(result?.results.flatMap((r) => (r.failedObjective ? [r.failedObjective] : [])) ?? []),
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || graded) return;
    setPending(true);
    setSubmitError(null);
    try {
      const response = await api.submitQuizAttempt(unitId, {
        answers: questions.map((q) => ({ questionId: q.id, optionId: selections[q.id] })),
      });
      setResult({ score: response.score, results: response.results });
      onGraded(response);
      requestAnimationFrame(() => summaryRef.current?.focus());
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo enviar el quiz.");
    } finally {
      setPending(false);
    }
  }

  function retry() {
    formRef.current?.reset();
    setResult(null);
    setSelections({});
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>("input")?.focus());
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} aria-busy={pending || undefined}>
      {result && (
        <div className="mb-6 rounded-xl border border-line bg-surface p-5">
          <h3 ref={summaryRef} tabIndex={-1} className="font-serif text-lg font-semibold">
            Resultado: {result.score.correct} de {result.score.total} correctas
          </h3>
          {failedObjectives.length > 0 ? (
            <div className="mt-3 flex items-start gap-3 rounded-lg bg-accent-soft p-3">
              <TargetIcon className="mt-0.5 shrink-0 text-accent" />
              <div className="text-sm">
                <p className="text-ink">
                  {failedObjectives.length === 1
                    ? "Detectamos un objetivo por reforzar: "
                    : "Detectamos objetivos por reforzar: "}
                  <strong>{failedObjectives.join("; ")}</strong>. El agente agregó una práctica enfocada en{" "}
                  {failedObjectives.length === 1 ? "ese error" : "cada uno"}.
                </p>
                <a
                  href="#refuerzo"
                  className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand underline underline-offset-2"
                >
                  Ir a la práctica de refuerzo
                  <ArrowRightIcon />
                </a>
              </div>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-2 text-success">
              <CheckIcon />
              ¡Todo correcto! Dominas los objetivos de esta lección.
            </p>
          )}
        </div>
      )}

      <div className="space-y-5">
        {questions.map((question, qi) => {
          const errorId = `${baseId}-q${qi}-error`;
          const questionResult = resultsById.get(question.id);
          return (
            <fieldset key={question.id} className="rounded-xl border border-line bg-surface p-5">
              <legend className="float-left mb-3 w-full">
                <span className="block text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Pregunta {qi + 1} de {questions.length}
                </span>
                <span className="mt-1 block font-serif text-lg leading-snug text-ink">
                  <InlineMarkdown sourceRefs={sourceRefs}>{question.prompt}</InlineMarkdown>
                </span>
              </legend>

              <div className="clear-both space-y-2">
                {question.options.map((option) => {
                  const selected = selections[question.id] === option.id;
                  const isCorrectOption = questionResult?.correctOptionId === option.id;
                  const isWrongPick = questionResult && selected && !questionResult.isCorrect;
                  const tone = isCorrectOption
                    ? "border-success bg-success-soft"
                    : isWrongPick
                      ? "border-danger bg-danger-soft"
                      : "border-line has-checked:border-brand has-checked:bg-brand-soft hover:border-line-strong";
                  return (
                    <label
                      key={option.id}
                      className={`flex items-start gap-3 rounded-lg border p-3 ${graded ? "" : "cursor-pointer"} ${tone}`}
                    >
                      <input
                        type="radio"
                        name={question.id}
                        value={option.id}
                        required
                        disabled={graded}
                        checked={selected}
                        onChange={() => setSelections((s) => ({ ...s, [question.id]: option.id }))}
                        data-error={errorId}
                        className="mt-1 size-4 shrink-0"
                      />
                      <span className="flex-1 text-ink">
                        <InlineMarkdown sourceRefs={sourceRefs}>{option.label}</InlineMarkdown>
                      </span>
                      {isCorrectOption && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-success">
                          <CheckIcon />
                          Correcta
                        </span>
                      )}
                      {isWrongPick && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-danger">
                          <XIcon />
                          Tu respuesta
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>

              <p id={errorId} className="error-msg mt-3 items-center gap-1.5 text-sm text-danger">
                <AlertIcon role="img" aria-label="Error" aria-hidden={false} />
                Elige una respuesta para esta pregunta.
              </p>

              {questionResult && (
                <p className="mt-3 rounded-lg bg-surface-muted p-3 text-sm text-ink">
                  <span className="font-semibold">{questionResult.isCorrect ? "Bien: " : "Explicación: "}</span>
                  <InlineMarkdown sourceRefs={sourceRefs}>{questionResult.explanation}</InlineMarkdown>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      {submitError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertIcon className="mt-0.5 shrink-0" />
          {submitError}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        {graded ? (
          <button
            type="button"
            onClick={retry}
            className="rounded-lg border border-line-strong px-5 py-2.5 font-semibold text-ink hover:border-brand hover:text-brand"
          >
            Intentar de nuevo
          </button>
        ) : (
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-2 rounded-lg border border-transparent bg-brand px-5 py-2.5 font-semibold text-brand-ink hover:bg-brand-hover disabled:cursor-progress"
          >
            {pending && <Spinner label="Calificando" />}
            {pending ? "Calificando…" : "Enviar respuestas"}
          </button>
        )}
      </div>
    </form>
  );
}
