import type { Exercise } from "@/lib/contracts";
import { Markdown } from "./Markdown";

const disclosure =
  "group rounded-md border border-line bg-surface-muted open:bg-surface [&>summary]:flex [&>summary]:cursor-pointer [&>summary]:items-center [&>summary]:gap-2 [&>summary]:px-4 [&>summary]:min-h-11 [&>summary]:py-2 [&>summary]:font-bold [&>summary]:select-none";

/** Enunciado, pistas y solución con <details> nativo (accesible sin JS). */
export function ExerciseCard({ exercise, sourceRefs = [] }: { exercise: Exercise; sourceRefs?: readonly string[] }) {
  return (
    <div className="ficha p-5 sm:p-6">
      <Markdown sourceRefs={sourceRefs}>{exercise.prompt}</Markdown>

      <div className="mt-5 space-y-2">
        {exercise.hints.map((hint, i) => (
          <details key={i} className={disclosure}>
            <summary className="text-ink hover:text-sello">
              {exercise.hints.length > 1 ? `Pista ${i + 1}` : "Ver una pista"}
            </summary>
            <Markdown sourceRefs={sourceRefs} className="px-4 pb-3 text-[1rem]">
              {hint}
            </Markdown>
          </details>
        ))}

        <details className={disclosure}>
          <summary className="text-sello hover:text-sello-hover">Ver la solución</summary>
          <Markdown sourceRefs={sourceRefs} className="px-4 pb-4">
            {exercise.solution}
          </Markdown>
        </details>
      </div>
    </div>
  );
}
