"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { rememberCourse } from "@/lib/recent-courses";
import { useUserInvalidSync } from "@/lib/use-user-invalid-sync";
import { AlertIcon } from "./Icons";
import { Spinner } from "./Spinner";

const SUGGESTIONS = ["Punteros en C", "Fotosíntesis", "Estadística descriptiva", "Historia de la imprenta"];

export function TopicForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState("");
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const id = useId();
  const inputId = `${id}-topic`;
  const errorId = `${id}-topic-error`;
  const hintId = `${id}-topic-hint`;

  useUserInvalidSync(formRef);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = topic.trim();
    setPending(true);
    setSubmitError(null);
    try {
      const { courseId } = await api.createCourse(value);
      rememberCourse({ id: courseId, topic: value });
      router.push(`/courses/${courseId}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo crear el curso.");
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="w-full" aria-busy={pending || undefined}>
      <h1 className="heading text-[clamp(2.2rem,1.5rem+3vw,3.5rem)] leading-[1.05]">
        <label htmlFor={inputId}>¿Qué quieres aprender hoy?</label>
      </h1>
      <p id={hintId} className="mt-4 max-w-[52ch] text-lg text-ink-muted">
        Escribe un tema y te preparamos un minicurso de tres lecciones para principiantes, con fuentes que puedes
        abrir, ejercicios y un quiz.
      </p>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <input
            ref={inputRef}
            id={inputId}
            name="topic"
            type="text"
            required
            minLength={2}
            maxLength={200}
            pattern="\s*\S.*\S\s*"
            autoComplete="off"
            spellCheck
            enterKeyHint="go"
            placeholder="Por ejemplo: punteros en C"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            data-error={errorId}
            aria-describedby={hintId}
            className="field-input min-h-14 w-full rounded-md border border-line-strong bg-surface px-4 text-lg text-ink placeholder:text-ink-muted/75 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 focus-visible:outline-none"
          />
          <p id={errorId} className="error-msg mt-2 items-center gap-1.5 text-sm text-danger">
            <AlertIcon role="img" aria-label="Error" aria-hidden={false} />
            Escribe un tema de al menos 2 caracteres.
          </p>
        </div>
        <button type="submit" className="btn btn-primary min-h-14 px-6" disabled={pending}>
          {pending && <Spinner label="Creando curso" />}
          {pending ? "Creando curso…" : "Generar curso"}
        </button>
      </div>

      {submitError && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertIcon className="mt-0.5 shrink-0" />
          <span>{submitError}</span>
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="meta" id={`${id}-suggestions`}>
          Ideas:
        </p>
        <ul className="flex flex-wrap gap-2" aria-labelledby={`${id}-suggestions`}>
          {SUGGESTIONS.map((suggestion) => (
            <li key={suggestion}>
              <button
                type="button"
                onClick={() => {
                  setTopic(suggestion);
                  inputRef.current?.focus();
                }}
                className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink transition-colors hover:border-brand hover:text-brand"
              >
                {suggestion}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
