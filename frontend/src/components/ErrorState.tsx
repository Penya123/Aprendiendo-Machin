import Link from "next/link";
import { ApiError } from "@/lib/api-error";
import { AlertIcon } from "./Icons";

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="hoja border-s-2 border-s-danger p-6">
      <p className="rotulo text-danger">{notFound ? "Error 404" : "Error"}</p>
      <p className="titular mt-2 flex items-center gap-2 text-2xl text-ink">
        <AlertIcon />
        {notFound ? "No encontramos este contenido" : "Algo salió mal"}
      </p>
      <p className="mt-2 font-serif text-[1.05rem] text-ink-muted">
        {notFound
          ? "Puede que el enlace sea de otra sesión o que el curso se haya eliminado."
          : error.message || "No se pudo cargar la información."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {onRetry && !notFound && (
          <button
            type="button"
            onClick={onRetry}
            className="btn btn-sm btn-tinta"
          >
            Reintentar
          </button>
        )}
        <Link href="/" className="btn btn-sm btn-line">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
