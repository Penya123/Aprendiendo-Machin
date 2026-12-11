import type { Exercise } from "@/lib/contracts";
import { Markdown } from "./Markdown";

/** Enunciado, pistas y solución con <details> nativo (accesible sin JS). */
export function ExerciseCard({ exercise }: { exercise: Exercise }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <Markdown>{exercise.prompt}</Markdown>

      {exercise.hints.length > 0 && (
        <div className="mt-4 space-y-2">
          {exercise.hints.map((hint, i) => (
            <details key={i} className="rounded-lg border border-line bg-surface-muted px-4 py-2">
              <summary className="cursor-pointer font-medium text-ink select-none">Pista {i + 1}</summary>
              <Markdown className="mt-2 text-[0.95rem]">{hint}</Markdown>
            </details>
          ))}
        </div>
      )}

      <details className="mt-3 rounded-lg border border-line px-4 py-2">
        <summary className="cursor-pointer font-medium text-brand select-none">Ver solución</summary>
        <Markdown className="mt-2">{exercise.solution}</Markdown>
      </details>
    </div>
  );
}
