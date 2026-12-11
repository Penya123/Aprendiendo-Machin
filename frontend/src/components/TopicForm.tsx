"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { rememberCourse } from "@/lib/recent-courses";
import { useUserInvalidSync } from "@/lib/use-user-invalid-sync";
import { AlertIcon, ArrowRightIcon } from "./Icons";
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
      <p className="rotulo">Nuevo minicurso</p>
      <label htmlFor={inputId} className="titular mt-2 block text-[1.9rem] text-ink">
        ¿Qué quieres aprender?
      </label>
      <p id={hintId} className="mt-2 font-serif text-[1.02rem] leading-snug text-ink-muted">
        Escribe un tema. Prepararemos un minicurso de tres lecciones para principiantes, con fuentes, ejercicios y quiz.
      </p>

      <div className="mt-5 flex flex-col gap-3">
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
            placeholder="Por ejemplo: Punteros en C"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            data-error={errorId}
            aria-describedby={hintId}
            className="field-input min-h-12 w-full border border-line-strong bg-paper/40 px-4 font-serif text-lg text-ink placeholder:text-ink-muted/80 focus-visible:border-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
          />
          <p id={errorId} className="error-msg mt-2 items-center gap-1.5 text-sm text-danger">
            <AlertIcon role="img" aria-label="Error" aria-hidden={false} />
            Escribe un tema de al menos 2 caracteres.
          </p>
        </div>
        <button
          type="submit"
          className="btn btn-tinta w-full"
          disabled={pending}
        >
          {pending ? (
            <>
              <Spinner label="Creando curso" />
              Creando curso…
            </>
          ) : (
            <>
              Generar curso
              <ArrowRightIcon />
            </>
          )}
        </button>
      </div>

      {submitError && (
        <p role="alert" className="mt-3 flex items-start gap-2 border-s-2 border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertIcon className="mt-0.5 shrink-0" />
          <span>{submitError}</span>
        </p>
      )}

      <div className="mt-5">
        <p className="rotulo" id={`${id}-suggestions`}>
          Prueba con
        </p>
        <ul className="mt-2 flex flex-wrap gap-2" aria-labelledby={`${id}-suggestions`}>
          {SUGGESTIONS.map((suggestion) => (
            <li key={suggestion}>
              <button
                type="button"
                onClick={() => {
                  setTopic(suggestion);
                  inputRef.current?.focus();
                }}
                className="chip"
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
