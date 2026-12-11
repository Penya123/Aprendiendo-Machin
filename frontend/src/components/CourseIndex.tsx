import Link from "next/link";
import type { UnitSummary } from "@/lib/contracts";
import { STATUS_META } from "@/lib/status";
import { ChevronRightIcon } from "./Icons";
import { StatusBadge } from "./StatusBadge";

/** Una lección se puede abrir en cuanto está lista (o lista con observaciones). */
export const canOpenUnit = (unit: UnitSummary) => unit.status === "ready" || unit.status === "needs_review";

/** Índice como ruta: un número por lección unido por una línea, porque se estudian en orden. */
export function CourseIndex({ courseId, units }: { courseId: string; units: UnitSummary[] }) {
  return (
    <ol className="relative">
      {units.map((unit, i) => {
        const open = canOpenUnit(unit);
        const last = i === units.length - 1;
        const showBadge = STATUS_META[unit.status].tone !== "success";
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className={`heading text-[1.3rem] ${open ? "text-ink group-hover:text-brand" : "text-ink-muted"}`}>
                  <span className="visually-hidden">Lección {unit.position}: </span>
                  {unit.title}
                </span>
                {showBadge && <StatusBadge status={unit.status} />}
              </span>
              {unit.objective && <span className="mt-1.5 block max-w-[60ch] text-ink-muted">{unit.objective}</span>}
            </span>
            {open && (
              <ChevronRightIcon className="mt-1.5 shrink-0 text-ink-muted transition-colors group-hover:text-brand" />
            )}
          </>
        );

        return (
          <li key={unit.id} className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 pb-3">
            {/* Número y línea de la ruta */}
            <span aria-hidden="true" className="relative flex justify-center">
              <span
                className={`z-10 inline-grid size-10 place-items-center rounded-full text-base font-bold ${
                  open ? "bg-brand text-brand-ink" : "border border-dashed border-line-strong bg-paper text-ink-muted"
                }`}
              >
                {unit.position}
              </span>
              {!last && <span className="absolute top-10 bottom-[-0.75rem] w-px bg-line-strong" />}
            </span>
            {open ? (
              <Link
                href={`/courses/${courseId}/units/${unit.id}`}
                className="group -mt-1 flex items-start gap-3 rounded-lg px-4 py-3 transition-colors hover:bg-surface"
              >
                {body}
              </Link>
            ) : (
              <div className="-mt-1 flex items-start gap-3 px-4 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
