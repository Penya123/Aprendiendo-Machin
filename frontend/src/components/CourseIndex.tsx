import Link from "next/link";
import type { UnitSummary } from "@/lib/contracts";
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
            <span className="inline-grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-muted font-serif text-lg font-semibold text-brand">
              {unit.position}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-serif text-lg font-semibold text-ink group-hover:text-brand">{unit.title}</span>
                <StatusBadge status={unit.status} />
              </span>
              {unit.objective && <span className="mt-1 block text-sm text-ink-muted">{unit.objective}</span>}
            </span>
            {open && <ArrowRightIcon className="mt-3 shrink-0 text-ink-muted group-hover:text-brand" />}
          </>
        );

        return (
          <li key={unit.id}>
            {open ? (
              <Link
                href={`/courses/${courseId}/units/${unit.id}`}
                className="group flex items-start gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-brand"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-4 rounded-xl border border-dashed border-line bg-surface/60 p-4">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
