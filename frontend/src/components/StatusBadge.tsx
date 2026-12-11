import { type AnyStatus, STATUS_META, type StatusTone } from "@/lib/status";
import { Spinner } from "./Spinner";

/** Lo terminado se sella con tinta; lo pendiente va a lápiz, punteado. */
const TONE_CLASS: Record<StatusTone, string> = {
  neutral: "lapiz",
  progress: "lapiz",
  success: "text-sello",
  warning: "text-warning",
  danger: "text-danger",
};

/** Estado como sello de goma: siempre con texto, nunca solo color. */
export function StatusBadge({ status, label }: { status: AnyStatus; label?: string }) {
  const meta = STATUS_META[status];
  const text = label ?? meta.label;
  return (
    <span className={`sello ${TONE_CLASS[meta.tone]}`}>
      {meta.tone === "progress" && <Spinner label={text} className="[--size:0.75rem]" />}
      <span aria-hidden={meta.tone === "progress" ? true : undefined}>{text}</span>
    </span>
  );
}
