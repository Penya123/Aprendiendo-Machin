import Link from "next/link";
import { ApiError } from "@/lib/api-error";
import { AlertIcon } from "./Icons";

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="panel max-w-2xl p-6">
      <p className="heading flex items-center gap-2 text-2xl">
        <AlertIcon className="shrink-0 text-danger" />
        {notFound ? "No encontramos este contenido" : "No se pudo cargar"}
      </p>
      <p className="mt-2 text-ink-muted">
        {notFound
          ? "Puede que el enlace sea de otra sesión o que el curso se haya eliminado."
          : error.message || "Revisa tu conexión y vuelve a intentarlo."}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {onRetry && !notFound && (
          <button type="button" onClick={onRetry} className="btn btn-sm btn-primary">
            Reintentar
          </button>
        )}
        <Link href="/" className="btn btn-sm btn-quiet">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
