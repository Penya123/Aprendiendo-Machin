import Link from "next/link";
import type { UnitSummary } from "@/lib/contracts";
import { toRoman } from "@/lib/roman";
import { ArrowRightIcon } from "./Icons";
import { StatusBadge } from "./StatusBadge";

/** Una lección se puede abrir en cuanto está lista (o lista con observaciones). */
export const canOpenUnit = (unit: UnitSummary) => unit.status === "ready" || unit.status === "needs_review";

export function CourseIndex({ courseId, units }: { courseId: string; units: UnitSummary[] }) {
  return (
    <ol className="space-y-3">
      {units.map((unit) => {
        const open = canOpenUnit(unit);
        const body = (
          <>
            <span aria-hidden="true" className="gotica min-w-16 shrink-0 pt-1 text-center text-[2.75rem] whitespace-nowrap text-brand">
              {toRoman(unit.position)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="rotulo block">
                <span className="visually-hidden">Lección {unit.position}. </span>
                <span aria-hidden="true">Lección {toRoman(unit.position)}</span>
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="font-serif text-[1.45rem] leading-tight tracking-[-0.015em] text-ink group-hover:text-brand">
                  {unit.title}
                </span>
                <StatusBadge status={unit.status} />
              </span>
              {unit.objective && (
                <span className="mt-2 block font-serif text-[1.02rem] leading-snug text-ink-muted">{unit.objective}</span>
              )}
            </span>
            {open && (
              <ArrowRightIcon className="mt-8 shrink-0 text-ink-muted transition-[translate] group-hover:translate-x-1 group-hover:text-brand" />
            )}
          </>
        );

        return (
          <li key={unit.id}>
            {open ? (
              <Link
                href={`/courses/${courseId}/units/${unit.id}`}
                className="hoja group flex items-start gap-4 p-5"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-4 border border-dashed border-line-strong bg-surface/50 p-5">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
