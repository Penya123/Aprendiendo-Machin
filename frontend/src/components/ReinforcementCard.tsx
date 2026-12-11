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
    // Ficha nueva que entra al cajón: borde rojo completo y el sello «Práctica» de la biblioteca.
    <article className="ficha entra relative overflow-hidden border-2 border-sello">
      <div className="ficha-cabecera flex items-baseline justify-between gap-3 bg-sello-soft px-5 pt-3 pb-2 sm:px-6">
        <span className="dato inline-flex items-center gap-1.5 font-bold text-sello">
          <TargetIcon className="shrink-0" />
          Ficha de práctica
        </span>
        <span className="sello text-sello">Práctica</span>
      </div>
      <header className="flex items-start gap-3 px-5 pt-5 sm:px-6">
        <div className="min-w-0 flex-1">
          <h3 className="heading text-[1.4rem]">{reinforcement.title ?? `Repaso: ${reinforcement.objective}`}</h3>
          <p className="meta mt-1.5">
            Preparada a partir de tu respuesta en el quiz.
            {reinforcement.title && ` Objetivo: ${reinforcement.objective}`}
          </p>
        </div>
      </header>

      <div className="px-5 py-5 sm:px-6">
        <p role="status" className={generating ? "flex items-center gap-2 text-ink-muted" : "visually-hidden"}>
          {generating && <Spinner label="Preparando práctica" />}
          {generating
            ? "El Diseñador está preparando una práctica y el Revisor comprobará la explicación antes de mostrarla…"
            : failed
              ? "No se pudo preparar la práctica de refuerzo."
              : "La práctica de refuerzo está lista."}
        </p>

        {failed && (
          <p className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft p-3 text-sm text-danger">
            <AlertIcon className="mt-0.5 shrink-0" />
            No se pudo preparar esta práctica. Vuelve a responder el quiz para intentarlo otra vez.
          </p>
        )}

        {reinforcement.status === "needs_review" && (
          <p className="mb-4 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
            <AlertIcon className="mt-0.5 shrink-0" />
            Esta práctica no superó por completo la revisión automática. Úsala con criterio.
          </p>
        )}

        {!generating && reinforcement.contentMarkdown && (
          <Markdown sourceRefs={sourceRefs}>{reinforcement.contentMarkdown}</Markdown>
        )}

        {!generating && reinforcement.exercise && (
          <div className="mt-6">
            <h4 className="mb-3 font-bold text-ink">Ejercicio de práctica</h4>
            <ExerciseCard exercise={reinforcement.exercise} sourceRefs={sourceRefs} />
          </div>
        )}
      </div>
    </article>
  );
}
