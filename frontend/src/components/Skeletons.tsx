import { Spinner } from "./Spinner";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`rounded-md bg-surface-muted ${className}`} />;
}

/** Marcadores que reservan el espacio del contenido para evitar saltos de diseño. */
export function CourseSkeleton() {
  return (
    <div>
      <p className="flex items-center gap-2 text-ink-muted">
        <Spinner label="Cargando curso" />
        Cargando curso…
      </p>
      <div aria-hidden="true" className="mt-6 max-w-3xl space-y-3">
        <Bar className="h-4 w-48" />
        <Bar className="h-10 w-3/4" />
        <Bar className="h-5 w-full" />
        <Bar className="h-5 w-2/3" />
      </div>
      <div aria-hidden="true" className="mt-10 space-y-3">
        {[1, 2, 3].map((i) => (
          <Bar key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function UnitSkeleton() {
  return (
    <div>
      <p className="flex items-center gap-2 text-ink-muted">
        <Spinner label="Cargando lección" />
        Cargando lección…
      </p>
      <div aria-hidden="true" className="mt-6 max-w-3xl space-y-3">
        <Bar className="h-4 w-40" />
        <Bar className="h-10 w-2/3" />
        <Bar className="h-5 w-full" />
        <Bar className="mt-8 h-5 w-full" />
        <Bar className="h-5 w-full" />
        <Bar className="h-5 w-5/6" />
        <Bar className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
