import type { Exercise } from "@/lib/contracts";
import { Markdown } from "./Markdown";

/** Enunciado, pistas y solución con <details> nativo (accesible sin JS). */
export function ExerciseCard({ exercise, sourceRefs = [] }: { exercise: Exercise; sourceRefs?: readonly string[] }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <Markdown sourceRefs={sourceRefs}>{exercise.prompt}</Markdown>

      {exercise.hints.length > 0 && (
        <div className="mt-4 space-y-2">
          {exercise.hints.map((hint, i) => (
            <details key={i} className="rounded-lg border border-line bg-surface-muted px-4 py-2">
              <summary className="cursor-pointer font-medium text-ink select-none">Pista {i + 1}</summary>
              <Markdown sourceRefs={sourceRefs} className="mt-2 text-[0.95rem]">
                {hint}
              </Markdown>
            </details>
          ))}
        </div>
      )}

      <details className="mt-3 rounded-lg border border-line px-4 py-2">
        <summary className="cursor-pointer font-medium text-brand select-none">Ver solución</summary>
        <Markdown sourceRefs={sourceRefs} className="mt-2">
          {exercise.solution}
        </Markdown>
      </details>
    </div>
  );
}
