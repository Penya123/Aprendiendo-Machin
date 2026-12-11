import { Spinner } from "./Spinner";

/**
 * Aviso cuando el sondeo falla pero ya hay datos en pantalla: se conservan y se sigue
 * reintentando en segundo plano (ver use-polled-resource). Desaparece al volver la respuesta.
 */
export function ReconnectNotice({ error }: { error: Error | null }) {
  return (
    <p
      role="status"
      className={
        error
          ? "mb-4 flex items-center gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning"
          : "visually-hidden"
      }
    >
      {error && (
        <>
          <Spinner label="Reconectando" />
          Se perdió la conexión con el servidor. Seguimos intentando; lo que ves está guardado.
        </>
      )}
    </p>
  );
}
