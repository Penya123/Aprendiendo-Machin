"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import type { CourseLevel } from "@/lib/contracts";
import { LEVEL_LABEL } from "@/lib/status";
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
  const [level, setLevel] = useState<CourseLevel>("beginner");
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const id = useId();
  const inputId = `${id}-topic`;
  const errorId = `${id}-topic-error`;
  const hintId = `${id}-topic-hint`;

  useUserInvalidSync(formRef);
  const today = useToday();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = topic.trim();
    setPending(true);
    setSubmitError(null);
    try {
      const { courseId } = await api.createCourse(value, level);
      rememberCourse({ id: courseId, topic: value });
      router.push(`/courses/${courseId}`, { transitionTypes: ["nav-forward"] });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo crear el curso.");
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} aria-busy={pending || undefined} className="relative">
      {/* Datos de la ficha y la raya roja */}
      <div className="ficha-cabecera flex items-baseline justify-between gap-4 px-5 pt-4 pb-2.5 sm:px-8">
        <span className="dato text-ink-muted">Ficha nueva</span>
        <span className="dato hidden text-ink-muted sm:inline">Un curso a tu nivel</span>
      </div>

      <div className="px-5 pt-6 pb-7 sm:px-8 sm:pt-8 sm:pb-9">
        <h1 className="heading max-w-[16ch] text-[clamp(2.3rem,1.4rem+3.6vw,4.1rem)] leading-[1.02]">
          <label htmlFor={inputId}>¿Qué quieres aprender hoy?</label>
        </h1>
        <p id={hintId} className="renglones mt-4 max-w-[54ch] font-serif text-[1.15rem] leading-[2.25rem] text-ink-muted">
          Escribe una materia o un tema y elige tu nivel. Investigamos las fuentes y preparamos un índice con las lecciones que necesitas.
        </p>

        <div className="mt-6">
          <label htmlFor={`${id}-level`} className="mb-2 block text-sm font-bold">Nivel</label>
          <select
            id={`${id}-level`}
            name="level"
            value={level}
            disabled={pending}
            onChange={(event) => setLevel(event.target.value as CourseLevel)}
            className="min-h-12 w-full rounded-md border-2 border-ink bg-surface px-3 text-ink focus-visible:border-sello focus-visible:outline-none sm:max-w-xs"
          >
            {(Object.entries(LEVEL_LABEL) as [CourseLevel, string][]).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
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
              className="field-input dato min-h-14 w-full rounded-md border-2 border-ink bg-surface px-4 text-[1.15rem] text-ink placeholder:text-ink-muted/80 focus-visible:border-sello focus-visible:outline-none"
            />
            <p id={errorId} className="error-msg mt-2 items-center gap-1.5 text-sm text-danger">
              <AlertIcon role="img" aria-label="Error" aria-hidden={false} />
              Escribe un tema de al menos 2 caracteres.
            </p>
          </div>
          <button type="submit" className="btn btn-sello min-h-14 px-7 text-[1.05rem]" disabled={pending}>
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
                  className="min-h-11 rounded-[3px] text-[0.95rem] border border-line-strong bg-surface px-3 text-ink transition-[color,border-color,translate] hover:-translate-y-px hover:border-sello hover:text-sello"
                >
                  {suggestion}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Sello con la fecha de hoy: se pone en el navegador para que sea la fecha real */}
      {today && (
        // La capa más cercana del parallax: el sello va por delante de la ficha.
        <span
          aria-hidden="true"
          className="px px-sello pointer-events-none absolute top-24 right-5 z-20 hidden sm:block lg:top-28 lg:right-12"
        >
          <span className="sello sella text-sello lg:text-base">{today}</span>
        </span>
      )}
    </form>
  );
}

const subscribeNever = () => () => {};
let todayCache: string | null = null;
const getToday = () =>
  (todayCache ??= new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date())
    .replace(/\./g, ""));

/** Fecha de hoy solo en el navegador (en el servidor no hay sello). */
function useToday() {
  return useSyncExternalStore(subscribeNever, getToday, () => null);
}
