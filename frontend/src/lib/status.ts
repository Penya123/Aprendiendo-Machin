import type { CourseLevel, CourseStatus, UnitStatus, WorkflowAgent } from "./contracts";

export type AnyStatus = CourseStatus | UnitStatus;

export type StatusTone = "neutral" | "progress" | "success" | "warning" | "danger";

export const STATUS_META: Record<AnyStatus, { label: string; tone: StatusTone }> = {
  queued: { label: "En cola", tone: "neutral" },
  generating: { label: "Generando", tone: "progress" },
  ready: { label: "Lista", tone: "success" },
  partial: { label: "Parcial", tone: "warning" },
  needs_review: { label: "Requiere revisión", tone: "warning" },
  failed: { label: "Falló", tone: "danger" },
};

export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = {
  queued: "En cola",
  generating: "Generando",
  ready: "Completo",
  partial: "Parcial",
  failed: "Falló",
};

export const LEVEL_LABEL: Record<CourseLevel, string> = {
  beginner: "Principiante",
  intermediate: "Intermedio",
  advanced: "Avanzado",
};

export const AGENT_LABEL: Record<WorkflowAgent, string> = {
  designer: "Diseñador",
  researcher: "Investigador",
  reviewer: "Revisor",
  system: "Sistema",
};

export const isInProgress = (status: AnyStatus) => status === "queued" || status === "generating";
