import Link from "next/link";
import { callNumber } from "@/lib/call-number";
import type { UnitSummary } from "@/lib/contracts";
import { StatusBadge } from "./StatusBadge";

/** Solo se abren las lecciones aprobadas por el Revisor; needs_review queda oculta. */
export const canOpenUnit = (unit: UnitSummary) => unit.status === "ready";

/**
 * Sello de cada lección. Con el curso cerrado no queda trabajo programado: nada puede seguir «en cola»
 * ni «en revisión», y solo la primera sin aprobar se intentó; las posteriores no se generaron.
 */
function unitSeal(unit: UnitSummary, units: UnitSummary[], active: boolean) {
  if (active || canOpenUnit(unit)) return { status: unit.status };
  const first = units.find((other) => !canOpenUnit(other));
  return { status: "failed" as const, label: unit === first ? "Sin cubrir" : "No generada" };
}

/**
 * Índice como guías de fichero: una ficha por lección con su pestaña escalonada (1 a la izquierda,
 * 2 al centro, 3 a la derecha), como las guías de un cajón. Lo pendiente va a lápiz.
 */
export function CourseIndex({ courseId, topic, units, active }: {
  courseId: string;
  topic: string;
  units: UnitSummary[];
  /** El curso se sigue generando. */
  active: boolean;
}) {
  const columns = Math.min(Math.max(units.length, 1), 4);
  return (
    <ol className="space-y-4">
      {units.map((unit, i) => {
        const open = canOpenUnit(unit);
        const tab = (
          <span
            className={`dato relative z-10 -mb-px inline-block rounded-t-md border border-b-0 px-4 pt-1.5 pb-1 ${
              open ? "border-line bg-surface text-sello" : "border-dashed border-line-strong bg-paper text-lapiz"
            }`}
            style={{ marginInlineStart: `calc(${i % columns} * (100% / ${columns}))` }}
          >
            {callNumber(topic, unit.position)}
          </span>
        );
        const body = (
          <span className="flex items-start gap-4 px-5 py-4 sm:px-6">
            <span className="min-w-0 flex-1">
              <span className="visually-hidden">Lección {unit.position}: </span>
              <span className={`heading block text-[1.35rem] ${open ? "group-hover:text-sello" : "text-ink-muted"}`}>
                {unit.title}
              </span>
              {unit.objective && <span className="mt-1.5 block max-w-[62ch] text-ink-muted">{unit.objective}</span>}
            </span>
            <span className="shrink-0 pt-1">
              <StatusBadge {...unitSeal(unit, units, active)} />
            </span>
          </span>
        );

        return (
          <li key={unit.id} className="entra flex flex-col">
            {tab}
            {open ? (
              <Link
                href={`/courses/${courseId}/units/${unit.id}`}
                transitionTypes={["nav-forward"]}
                className="ficha group block transition-[translate,box-shadow] hover:-translate-y-0.5"
              >
                {body}
              </Link>
            ) : (
              <div className="rounded-lg border border-dashed border-line-strong">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
