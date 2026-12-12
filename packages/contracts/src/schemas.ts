import { z } from "zod";

// ---------------------------------------------------------------------
// Estados: mismos valores que los enums de supabase/migrations/0001_init.sql
// ---------------------------------------------------------------------
export const courseStatusSchema = z.enum(["queued", "generating", "ready", "partial", "failed"]);
/** Lo usan las unidades y las prácticas de refuerzo. */
export const unitStatusSchema = z.enum(["queued", "generating", "ready", "needs_review", "failed"]);
export const courseLevelSchema = z.enum(["beginner", "intermediate", "advanced"]);
export const workflowAgentSchema = z.enum(["designer", "researcher", "reviewer", "system"]);
export const workflowStepSchema = z.enum([
  "plan",
  "research",
  "draft",
  "review",
  "save",
  "retry",
  "grade",
  "reinforce",
  "error",
]);

export type CourseStatus = z.infer<typeof courseStatusSchema>;
export type UnitStatus = z.infer<typeof unitStatusSchema>;
export type CourseLevel = z.infer<typeof courseLevelSchema>;
export type WorkflowAgent = z.infer<typeof workflowAgentSchema>;
export type WorkflowStep = z.infer<typeof workflowStepSchema>;

// ---------------------------------------------------------------------
// Salidas estructuradas de los agentes: Output.object({ schema })
//
// Sin campos opcionales (usar null) ni .min()/.url() en textos: las salidas
// estructuradas no admiten todo JSON Schema. Los refine() no viajan al modelo,
// pero sí se comprueban al recibir la respuesta.
// ---------------------------------------------------------------------
const text = z.string().refine((value) => value.trim().length > 0, "No puede estar vacío");

/** Se guarda tal cual en units.exercise y reinforcements.exercise. */
export const exerciseSchema = z.object({
  prompt: text,
  hints: z.array(text),
  solution: text,
});
export type Exercise = z.infer<typeof exerciseSchema>;

/** Diseñador, al planear. El orden del arreglo es el orden del índice. */
export const planSchema = z.object({
  title: text,
  summary: text,
  units: z.array(z.object({ title: text, objective: text })).min(1).max(20),
});
export type Plan = z.infer<typeof planSchema>;

export const draftQuestionSchema = z
  .object({
    prompt: text,
    objective: text.describe("Objetivo concreto que evalúa; si se falla, se refuerza"),
    options: z.array(text).min(2).max(6),
    correctOptionIndex: z.number().int().min(0).describe("Posición en options, empezando en 0"),
    explanation: text,
  })
  .refine((question) => question.correctOptionIndex < question.options.length, {
    message: "correctOptionIndex no corresponde a ninguna opción",
    path: ["correctOptionIndex"],
  });

/** Diseñador, al redactar. Contiene las respuestas: nunca enviar al navegador. */
export const lessonSchema = z.object({
  lessonMarkdown: text.describe("Markdown sin HTML. Cita las fuentes en el texto como [S1]"),
  exampleMarkdown: text,
  exercise: exerciseSchema,
  citations: z
    .array(
      z.object({
        sourceRef: text.describe("ref de una fuente recibida, por ejemplo S1"),
        claim: text,
        excerpt: text.describe("Fragmento de la fuente que respalda la afirmación"),
      }),
    )
    .min(1),
  questions: z.array(draftQuestionSchema).min(1),
});
export type Lesson = z.infer<typeof lessonSchema>;

/** Revisor, para lecciones y refuerzos. Se guarda en review_notes. */
export const reviewSchema = z.object({
  approved: z.boolean(),
  needsMoreEvidence: z
    .boolean()
    .describe("true: vuelve al Investigador. false sin aprobar: vuelve al Diseñador"),
  missingEvidence: z.string().nullable().describe("Qué evidencia falta buscar, o null"),
  corrections: z.array(
    z.object({
      target: z.enum(["lesson", "example", "exercise", "citations", "quiz"]),
      excerpt: z
        .string()
        .nullable()
        .describe("Fragmento literal del contenido que hay que corregir, o null si lo que hay es una omisión"),
      issue: text,
      suggestion: text,
    }),
  ),
});
export type Review = z.infer<typeof reviewSchema>;

/** Diseñador, al reforzar un objetivo fallado. */
export const reinforcementSchema = z.object({
  title: text,
  contentMarkdown: text,
  exercise: exerciseSchema,
});
export type Reinforcement = z.infer<typeof reinforcementSchema>;

// ---------------------------------------------------------------------
// Evaluación (solo servidor)
// ---------------------------------------------------------------------

/** question_answers + questions.objective: entrada de la calificación. */
export const answerKeyEntrySchema = z.object({
  questionId: z.uuid(),
  objective: z.string(),
  correctOptionId: z.uuid(),
  explanation: z.string(),
});
export type AnswerKeyEntry = z.infer<typeof answerKeyEntrySchema>;
