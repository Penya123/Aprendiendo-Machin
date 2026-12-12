import { z } from "zod";
import {
  courseLevelSchema,
  courseStatusSchema,
  exerciseSchema,
  unitStatusSchema,
  workflowAgentSchema,
  workflowStepSchema,
} from "./schemas";

// Todas las rutas exigen Authorization: Bearer <token de Supabase>.

const timestamp = z.iso.datetime({ offset: true });

// ---------------------------------------------------------------------
// Errores: cualquier respuesta que no sea 2xx
// ---------------------------------------------------------------------
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum([
      "invalid_request", // 400
      "unauthorized", // 401
      "not_found", // 404: no existe o pertenece a otro usuario
      "unit_not_ready", // 409: la unidad no está en ready ni needs_review
      "internal_error", // 500
    ]),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// ---------------------------------------------------------------------
// POST /api/courses → 202
// ---------------------------------------------------------------------
export const createCourseRequestSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  level: courseLevelSchema.default("beginner"),
});
export type CreateCourseRequest = z.input<typeof createCourseRequestSchema>;

export const createCourseResponseSchema = z.object({ courseId: z.uuid() });
export type CreateCourseResponse = z.infer<typeof createCourseResponseSchema>;

// ---------------------------------------------------------------------
// GET /api/courses/:courseId → 200
// ---------------------------------------------------------------------
export const unitSummarySchema = z.object({
  id: z.uuid(),
  position: z.number().int().min(1),
  title: z.string(),
  objective: z.string(),
  status: unitStatusSchema,
});
export type UnitSummary = z.infer<typeof unitSummarySchema>;

export const workflowEventSchema = z.object({
  id: z.number().int(),
  unitId: z.uuid().nullable(),
  agent: workflowAgentSchema,
  step: workflowStepSchema,
  message: z.string(),
  createdAt: timestamp,
});
export type WorkflowEvent = z.infer<typeof workflowEventSchema>;

export const getCourseResponseSchema = z.object({
  id: z.uuid(),
  topic: z.string(),
  /** null hasta que se guarda el plan; mientras tanto, mostrar topic. */
  title: z.string().nullable(),
  summary: z.string().nullable(),
  level: courseLevelSchema,
  /** null antes del índice; después coincide con units.length. */
  lessonCount: z.number().int().min(1).max(20).nullable(),
  /** Tamaño original del plan; no disminuye con una fusión. null antes del índice. */
  initialLessonCount: z.number().int().min(1).max(20).nullable(),
  status: courseStatusSchema,
  error: z.string().nullable(),
  /** Ordenadas por position. Vacío hasta que se guarda el plan. */
  units: z.array(unitSummarySchema),
  /** Las 50 acciones más recientes de los agentes, de la más antigua a la más nueva. */
  events: z.array(workflowEventSchema),
  createdAt: timestamp,
});
export type GetCourseResponse = z.infer<typeof getCourseResponseSchema>;

// ---------------------------------------------------------------------
// POST /api/units/:unitId/quiz-attempts → 200
// ---------------------------------------------------------------------
export const reinforcementViewSchema = z.object({
  id: z.uuid(),
  /** Objetivo fallado. Hay una sola práctica por objetivo. */
  objective: z.string(),
  status: unitStatusSchema,
  /** Los tres son null hasta que status es ready o needs_review. */
  title: z.string().nullable(),
  contentMarkdown: z.string().nullable(),
  exercise: exerciseSchema.nullable(),
});
export type ReinforcementView = z.infer<typeof reinforcementViewSchema>;

/** Se puede contestar todo el quiz o solo algunas preguntas. */
export const createQuizAttemptRequestSchema = z.object({
  answers: z
    .array(z.object({ questionId: z.uuid(), optionId: z.uuid() }))
    .min(1)
    .refine(
      (answers) => new Set(answers.map((answer) => answer.questionId)).size === answers.length,
      "Solo se admite una respuesta por pregunta",
    ),
});
export type CreateQuizAttemptRequest = z.infer<typeof createQuizAttemptRequestSchema>;

export const questionResultSchema = z.object({
  questionId: z.uuid(),
  selectedOptionId: z.uuid(),
  isCorrect: z.boolean(),
  correctOptionId: z.uuid(),
  explanation: z.string(),
  /** null si acertó. */
  failedObjective: z.string().nullable(),
});
export type QuestionResult = z.infer<typeof questionResultSchema>;

export const quizResultSchema = z.object({
  /** total cuenta las preguntas contestadas. */
  score: z.object({ correct: z.number().int().min(0), total: z.number().int().min(1) }),
  results: z.array(questionResultSchema).min(1),
});
export type QuizResult = z.infer<typeof quizResultSchema>;

export const createQuizAttemptResponseSchema = quizResultSchema.extend({
  /** Una por objetivo fallado en este intento; vacío si acertó todo. */
  reinforcements: z.array(reinforcementViewSchema),
});
export type CreateQuizAttemptResponse = z.infer<typeof createQuizAttemptResponseSchema>;

// ---------------------------------------------------------------------
// GET /api/units/:unitId → 200
// ---------------------------------------------------------------------
export const sourceSchema = z.object({
  id: z.uuid(),
  /** Identificador que aparece en lessonMarkdown, por ejemplo [S1]. */
  ref: z.string(),
  title: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  excerpts: z.array(z.string()),
});
export type Source = z.infer<typeof sourceSchema>;

export const citationSchema = z.object({
  id: z.uuid(),
  sourceId: z.uuid(),
  claim: z.string(),
  excerpt: z.string().nullable(),
});
export type Citation = z.infer<typeof citationSchema>;

/** Pregunta visible para el alumno: nunca incluye la respuesta correcta. */
export const questionSchema = z.object({
  id: z.uuid(),
  position: z.number().int().min(1),
  prompt: z.string(),
  objective: z.string(),
  options: z.array(
    z.object({ id: z.uuid(), position: z.number().int().min(1), label: z.string() }),
  ),
});
export type Question = z.infer<typeof questionSchema>;

export const getUnitResponseSchema = unitSummarySchema.extend({
  courseId: z.uuid(),
  /** Contenido null y listas vacías hasta que status es ready o needs_review. */
  lessonMarkdown: z.string().nullable(),
  exampleMarkdown: z.string().nullable(),
  exercise: exerciseSchema.nullable(),
  sources: z.array(sourceSchema),
  citations: z.array(citationSchema),
  questions: z.array(questionSchema),
  /** Última respuesta del alumno a cada pregunta, para conservarla al recargar. */
  latestResult: quizResultSchema.nullable(),
  /** Prácticas del alumno en esta unidad, en cualquier estado. */
  reinforcements: z.array(reinforcementViewSchema),
});
export type GetUnitResponse = z.infer<typeof getUnitResponseSchema>;
