import Link from "next/link";
import { ApiError } from "@/lib/api-error";
import { AlertIcon } from "./Icons";

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="rounded-xl border border-line bg-surface p-6">
      <p className="flex items-center gap-2 font-serif text-lg font-semibold text-danger">
        <AlertIcon />
        {notFound ? "No encontramos este contenido" : "Algo salió mal"}
      </p>
      <p className="mt-2 text-ink-muted">
        {notFound
          ? "Puede que el enlace sea de otra sesión o que el curso se haya eliminado."
          : error.message || "No se pudo cargar la información."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {onRetry && !notFound && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-transparent bg-brand px-4 py-2 font-semibold text-brand-ink hover:bg-brand-hover"
          >
            Reintentar
          </button>
        )}
        <Link href="/" className="rounded-lg border border-line px-4 py-2 font-semibold text-ink hover:border-brand">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
