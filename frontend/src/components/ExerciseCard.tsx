import type { Exercise } from "@/lib/contracts";
import { Markdown } from "./Markdown";

/** Enunciado, pistas y solución con <details> nativo (accesible sin JS). */
export function ExerciseCard({ exercise, sourceRefs = [] }: { exercise: Exercise; sourceRefs?: readonly string[] }) {
  return (
    <div className="hoja p-5 sm:p-6">
      <Markdown sourceRefs={sourceRefs}>{exercise.prompt}</Markdown>

      {exercise.hints.length > 0 && (
        <div className="mt-4 space-y-2">
          {exercise.hints.map((hint, i) => (
            <details key={i} className="border border-line bg-surface-muted px-4 py-2.5">
              <summary className="rotulo cursor-pointer text-ink select-none">Pista {i + 1}</summary>
              <Markdown sourceRefs={sourceRefs} className="mt-2 text-[0.95rem]">
                {hint}
              </Markdown>
            </details>
          ))}
        </div>
      )}

      <details className="mt-3 border border-line-strong px-4 py-2.5">
        <summary className="rotulo cursor-pointer text-brand select-none">Ver solución</summary>
        <Markdown sourceRefs={sourceRefs} className="mt-2">
          {exercise.solution}
        </Markdown>
      </details>
    </div>
  );
}
