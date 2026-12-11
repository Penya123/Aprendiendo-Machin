/**
 * Tipos de la API que consume el frontend.
 *
 * Reflejan el contrato de AGENTS.md y el esquema de supabase/migrations/0001_init.sql.
 * Cuando Backend publique `@deskathon/contracts` (packages/contracts/), reemplazar
 * este archivo por `export * from "@deskathon/contracts"` y ajustar los nombres que cambien.
 *
 * Campos marcados como PROPUESTA no están en el contrato mínimo; el frontend los usa
 * si llegan y funciona sin ellos.
 */

export type CourseStatus = "queued" | "generating" | "ready" | "partial" | "failed";
export type UnitStatus = "queued" | "generating" | "ready" | "needs_review" | "failed";
export type ReinforcementStatus = UnitStatus;
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type WorkflowAgent = "designer" | "researcher" | "reviewer" | "system";
export type WorkflowStep =
  "plan" | "research" | "draft" | "review" | "save" | "retry" | "grade" | "reinforce" | "error";

/* POST /api/courses */
export interface CreateCourseRequest {
  topic: string;
}
export interface CreateCourseResponse {
  courseId: string;
}

/* GET /api/courses/:courseId */
export interface UnitSummary {
  id: string;
  position: number;
  title: string;
  status: UnitStatus;
  /** PROPUESTA: objetivo de la unidad para mostrarlo en el índice. */
  objective?: string;
}

export interface WorkflowEvent {
  id: number;
  agent: WorkflowAgent;
  step: WorkflowStep;
  message: string;
  createdAt: string;
  unitId?: string | null;
}

export interface CourseResponse {
  id: string;
  topic: string;
  title: string | null;
  summary: string | null;
  level: CourseLevel;
  lessonCount: number;
  status: CourseStatus;
  error: string | null;
  units: UnitSummary[];
  /** PROPUESTA: últimas acciones reales de `workflow_events`, en orden cronológico. */
  events?: WorkflowEvent[];
}

/* GET /api/units/:unitId */
export interface Exercise {
  /** Markdown */
  prompt: string;
  hints: string[];
  /** Markdown */
  solution: string;
}

export interface Source {
  id: string;
  /** Asignado por la app, p. ej. "S1" */
  ref: string;
  title: string;
  url: string;
  excerpts: string[];
}

export interface Citation {
  id: string;
  sourceId: string;
  claim: string;
  excerpt: string | null;
}

export interface QuestionOption {
  id: string;
  position: number;
  label: string;
}

export interface Question {
  id: string;
  position: number;
  prompt: string;
  objective: string;
  options: QuestionOption[];
}

export interface Reinforcement {
  id: string;
  objective: string;
  status: ReinforcementStatus;
  title: string | null;
  /** Markdown */
  contentMarkdown: string | null;
  exercise: Exercise | null;
  error: string | null;
}

export interface UnitResponse {
  id: string;
  courseId: string;
  position: number;
  title: string;
  objective: string;
  status: UnitStatus;
  lessonMarkdown: string | null;
  exampleMarkdown: string | null;
  exercise: Exercise | null;
  error: string | null;
  sources: Source[];
  citations: Citation[];
  /** Sin la respuesta correcta: esa solo llega en el resultado del intento. */
  questions: Question[];
  /** Prácticas de refuerzo del alumno para esta unidad. */
  reinforcements: Reinforcement[];
  /** PROPUESTA: último intento del alumno, para mostrarlo tras recargar. */
  lastAttempt?: QuizAttemptResponse | null;
}

/* POST /api/units/:unitId/quiz-attempts */
export interface QuizAttemptRequest {
  answers: { questionId: string; optionId: string }[];
}

export interface QuestionResult {
  questionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
  correctOptionId: string;
  explanation: string;
}

export interface QuizAttemptResponse {
  score: { correct: number; total: number };
  results: QuestionResult[];
  failedObjective: string | null;
  reinforcement: { id: string; status: ReinforcementStatus } | null;
}
