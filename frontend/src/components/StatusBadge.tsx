import { type AnyStatus, STATUS_META, type StatusTone } from "@/lib/status";
import { AlertIcon, CheckIcon, ClockIcon, XIcon } from "./Icons";
import { Spinner } from "./Spinner";

const TONE_CLASS: Record<StatusTone, string> = {
  neutral: "bg-surface-muted text-ink-muted border-line",
  progress: "bg-brand-soft text-brand border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
};

/** Estado con texto + icono: nunca solo color. */
export function StatusBadge({ status, label }: { status: AnyStatus; label?: string }) {
  const meta = STATUS_META[status];
  const text = label ?? meta.label;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASS[meta.tone]}`}
    >
      {meta.tone === "progress" ? (
        <Spinner label={text} className="[--size:0.8rem]" />
      ) : meta.tone === "success" ? (
        <CheckIcon />
      ) : meta.tone === "danger" ? (
        <XIcon />
      ) : meta.tone === "warning" ? (
        <AlertIcon />
      ) : (
        <ClockIcon />
      )}
      <span aria-hidden={meta.tone === "progress" ? true : undefined}>{text}</span>
    </span>
  );
}
