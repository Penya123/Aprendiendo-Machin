import type { Reinforcement } from "@/lib/contracts";
import { isInProgress } from "@/lib/status";
import { ExerciseCard } from "./ExerciseCard";
import { AlertIcon, TargetIcon } from "./Icons";
import { Markdown } from "./Markdown";
import { Spinner } from "./Spinner";

/** Práctica que el agente agregó al curso a partir del error del alumno. */
export function ReinforcementCard({
  reinforcement,
  sourceRefs = [],
}: {
  reinforcement: Reinforcement;
  /** Refs de las fuentes de la unidad, para enlazar las marcas [S1] de la práctica. */
  sourceRefs?: readonly string[];
}) {
  const generating = isInProgress(reinforcement.status);
  const failed = reinforcement.status === "failed";

  return (
    <article className="hoja overflow-hidden border-accent/60 shadow-lift">
      <header className="flex flex-wrap items-start gap-3 border-b border-accent/40 bg-accent-soft px-5 py-5">
        <TargetIcon className="mt-1 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="rotulo text-accent">Práctica de refuerzo</p>
          <h3 className="titular mt-2 text-[1.7rem] text-ink">
            {reinforcement.title ?? `Refuerzo: ${reinforcement.objective}`}
          </h3>
          <p className="mt-2 font-serif text-ink-muted">Objetivo a reforzar: {reinforcement.objective}</p>
        </div>
      </header>

      <div className="px-5 py-5">
        <p role="status" className={generating ? "flex items-center gap-2 text-ink-muted" : "visually-hidden"}>
          {generating && <Spinner label="Preparando práctica" />}
          {generating
            ? "El Diseñador está preparando una práctica y el Revisor comprobará la explicación antes de mostrarla…"
            : failed
              ? "No se pudo preparar la práctica de refuerzo."
              : "La práctica de refuerzo está lista."}
        </p>

        {failed && (
          <p className="flex items-start gap-2 border-s-2 border-danger bg-danger-soft p-3 text-sm text-danger">
            <AlertIcon className="mt-0.5 shrink-0" />
            No se pudo preparar esta práctica. Vuelve a responder el quiz para intentarlo otra vez.
          </p>
        )}

        {reinforcement.status === "needs_review" && (
          <p className="mb-4 flex items-start gap-2 border-s-2 border-warning bg-warning-soft p-3 text-sm text-warning">
            <AlertIcon className="mt-0.5 shrink-0" />
            Esta práctica no superó por completo la revisión automática. Úsala con criterio.
          </p>
        )}

        {!generating && reinforcement.contentMarkdown && (
          <Markdown sourceRefs={sourceRefs}>{reinforcement.contentMarkdown}</Markdown>
        )}

        {!generating && reinforcement.exercise && (
          <div className="mt-5">
            <h4 className="rotulo mb-3 text-ink">Ejercicio de práctica</h4>
            <ExerciseCard exercise={reinforcement.exercise} sourceRefs={sourceRefs} />
          </div>
        )}
      </div>
    </article>
  );
}
