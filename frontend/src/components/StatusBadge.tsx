import { type AnyStatus, STATUS_META, type StatusTone } from "@/lib/status";
import { AlertIcon, CheckIcon, ClockIcon, XIcon } from "./Icons";
import { Spinner } from "./Spinner";

const TONE_CLASS: Record<StatusTone, string> = {
  neutral: "text-ink-muted border-line-strong",
  progress: "bg-brand-soft text-brand border-brand/40",
  success: "bg-success-soft text-success border-success/40",
  warning: "bg-warning-soft text-warning border-warning/40",
  danger: "bg-danger-soft text-danger border-danger/40",
};

/** Estado con texto + icono: nunca solo color. */
export function StatusBadge({ status, label }: { status: AnyStatus; label?: string }) {
  const meta = STATUS_META[status];
  const text = label ?? meta.label;
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[0.68rem] leading-none font-medium tracking-[0.06em] whitespace-nowrap uppercase ${TONE_CLASS[meta.tone]}`}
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
