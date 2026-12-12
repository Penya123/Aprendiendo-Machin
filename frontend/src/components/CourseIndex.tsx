import Link from "next/link";
import { callNumber } from "@/lib/call-number";
import type { UnitSummary } from "@/lib/contracts";
import { StatusBadge } from "./StatusBadge";

/** Solo se abren las lecciones aprobadas por el Revisor; needs_review queda oculta. */
export const canOpenUnit = (unit: UnitSummary) => unit.status === "ready";

/** Una ficha y enlace por lección aprobada. Lo pendiente solo figura en el progreso general. */
export function CourseIndex({ courseId, topic, units }: {
  courseId: string;
  topic: string;
  units: UnitSummary[];
}) {
  const ready = units.filter(canOpenUnit);
  const columns = Math.min(Math.max(ready.length, 1), 4);
  return (
    <ol className="space-y-4">
      {ready.map((unit, i) => {
        const tab = (
          <span
            className="dato relative z-10 -mb-px inline-block rounded-t-md border border-b-0 border-line bg-surface px-4 pt-1.5 pb-1 text-sello"
            style={{ marginInlineStart: `calc(${i % columns} * (100% / ${columns}))` }}
          >
            {callNumber(topic, unit.position)}
          </span>
        );
        const body = (
          <span className="flex items-start gap-4 px-5 py-4 sm:px-6">
            <span className="min-w-0 flex-1">
              <span className="visually-hidden">Lección {unit.position}: </span>
              <span className="heading block text-[1.35rem] group-hover:text-sello">
                {unit.title}
              </span>
              {unit.objective && <span className="mt-1.5 block max-w-[62ch] text-ink-muted">{unit.objective}</span>}
            </span>
            <span className="shrink-0 pt-1">
              <StatusBadge status="ready" />
            </span>
          </span>
        );

        return (
          <li key={unit.id} className="entra flex flex-col">
            {tab}
            <Link
                href={`/courses/${courseId}/units/${unit.id}`}
                transitionTypes={["nav-forward"]}
                className="ficha group block transition-[translate,box-shadow] hover:-translate-y-0.5"
              >
                {body}
              </Link>
          </li>
        );
      })}
    </ol>
  );
}
