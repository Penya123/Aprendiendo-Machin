import { randomUUID } from "node:crypto";
import type { AnswerKeyEntry, QuizResult, UnitStatus } from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "../supabase/admin";

/** Una unidad y las opciones de cada pregunta, para validar un intento. Sin respuestas. */
export interface QuizUnit {
  id: string;
  courseId: string;
  position: number;
  status: UnitStatus;
  questions: { id: string; objective: string; optionIds: string[] }[];
}

export function createAttemptRepository(db: SupabaseClient) {
  return {
    /** null si no existe o pertenece a otro usuario. */
    async findQuiz(unitId: string, userId: string): Promise<QuizUnit | null> {
      const row = unwrap(
        await db
          .from("units")
          .select(
            "id, course_id, position, status, courses!inner(user_id), questions(id, objective, options:question_options(id))",
          )
          .eq("id", unitId)
          .eq("courses.user_id", userId)
          .maybeSingle(),
      );
      return (
        row && {
          id: row.id,
          courseId: row.course_id,
          position: row.position,
          status: row.status,
          questions: row.questions.map((question) => ({
            id: question.id,
            objective: question.objective,
            optionIds: question.options.map((option) => option.id),
          })),
        }
      );
    },

    /** Respuestas correctas de las preguntas contestadas. No salen del servidor sin un intento. */
    async loadAnswerKey(questions: Pick<QuizUnit["questions"][number], "id" | "objective">[]): Promise<AnswerKeyEntry[]> {
      const objectives = new Map(questions.map((question) => [question.id, question.objective]));
      const rows = unwrap(
        await db
          .from("question_answers")
          .select("question_id, correct_option_id, explanation")
          .in("question_id", [...objectives.keys()]),
      );
      return (rows ?? []).map((row) => ({
        questionId: row.question_id,
        objective: objectives.get(row.question_id)!,
        correctOptionId: row.correct_option_id,
        explanation: row.explanation,
      }));
    },

    /** Guarda todo el intento en un solo insert. Devuelve el id de intento de cada pregunta. */
    async save(userId: string, unitId: string, results: QuizResult["results"]): Promise<Map<string, string>> {
      const ids = new Map(results.map((result) => [result.questionId, randomUUID() as string]));
      unwrap(
        await db.from("quiz_attempts").insert(
          results.map((result) => ({
            id: ids.get(result.questionId),
            user_id: userId,
            unit_id: unitId,
            question_id: result.questionId,
            selected_option_id: result.selectedOptionId,
            is_correct: result.isCorrect,
            failed_objective: result.failedObjective,
          })),
        ),
      );
      return ids;
    },
  };
}
export type AttemptRepository = ReturnType<typeof createAttemptRepository>;
