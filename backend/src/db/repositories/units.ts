import { randomUUID } from "node:crypto";
import {
  getUnitResponseSchema,
  type CourseLevel,
  type GetUnitResponse,
  type Lesson,
  type QuizResult,
  type Review,
  type UnitStatus,
} from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "../supabase/admin";

/** Fuente recuperada, con el ref (S1, S2…) que le asignó la app. */
export interface RetrievedSource {
  ref: string;
  title: string;
  url: string;
  excerpts: string[];
  query: string;
}

export interface WorkflowUnit {
  id: string;
  courseId: string;
  position: number;
  title: string;
  objective: string;
  status: UnitStatus;
  course: { topic: string; level: CourseLevel };
}

export interface UnitContent {
  status: "ready" | "needs_review";
  lesson: Lesson;
  sources: RetrievedSource[];
  review: Review;
}

const PENDING = ["queued", "generating"];
/** Estados con contenido visible para el alumno. */
export const isReadable = (status: UnitStatus) => status === "ready" || status === "needs_review";

export function createUnitRepository(db: SupabaseClient) {
  async function latestResult(unitId: string, userId: string): Promise<QuizResult | null> {
    const attempts = unwrap(
      await db
        .from("quiz_attempts")
        .select("question_id, selected_option_id, is_correct, failed_objective")
        .eq("unit_id", unitId)
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    );
    if (!attempts?.length) return null;

    const latest = new Map<string, (typeof attempts)[number]>();
    for (const attempt of attempts) {
      if (!latest.has(attempt.question_id)) latest.set(attempt.question_id, attempt);
    }
    // Solo se leen las respuestas de preguntas que el alumno ya contestó.
    const answers = unwrap(
      await db
        .from("question_answers")
        .select("question_id, correct_option_id, explanation")
        .in("question_id", [...latest.keys()]),
    );
    const results = (answers ?? []).map((answer) => {
      const attempt = latest.get(answer.question_id)!;
      return {
        questionId: answer.question_id,
        selectedOptionId: attempt.selected_option_id,
        isCorrect: attempt.is_correct,
        correctOptionId: answer.correct_option_id,
        explanation: answer.explanation,
        failedObjective: attempt.failed_objective,
      };
    });
    if (results.length === 0) return null;
    return {
      score: { correct: results.filter((result) => result.isCorrect).length, total: results.length },
      results,
    };
  }

  async function listReinforcements(unitId: string, userId: string) {
    const rows = unwrap(
      await db
        .from("reinforcements")
        .select("id, objective, status, title, content_markdown, exercise")
        .eq("unit_id", unitId)
        .eq("user_id", userId)
        .order("created_at"),
    );
    return (rows ?? []).map((row) => {
      const readable = isReadable(row.status);
      return {
        id: row.id,
        objective: row.objective,
        status: row.status,
        title: readable ? row.title : null,
        contentMarkdown: readable ? row.content_markdown : null,
        exercise: readable ? row.exercise : null,
      };
    });
  }

  return {
    /** null si no existe o pertenece a otro usuario. Nunca incluye respuestas sin contestar. */
    async getForUser(unitId: string, userId: string): Promise<GetUnitResponse | null> {
      const row = unwrap(
        await db
          .from("units")
          .select(
            `id, course_id, position, title, objective, status, lesson_markdown, example_markdown, exercise,
             courses!inner(user_id),
             sources(id, ref, title, url, excerpts),
             citations(id, source_id, claim, excerpt),
             questions(id, position, prompt, objective, options:question_options(id, position, label))`,
          )
          .eq("id", unitId)
          .eq("courses.user_id", userId)
          .order("position", { referencedTable: "questions" })
          .order("position", { referencedTable: "questions.question_options" })
          .maybeSingle(),
      );
      if (!row) return null;

      const readable = isReadable(row.status);
      const [result, reinforcements] = readable
        ? await Promise.all([latestResult(unitId, userId), listReinforcements(unitId, userId)])
        : [null, []];

      return getUnitResponseSchema.parse({
        id: row.id,
        courseId: row.course_id,
        position: row.position,
        title: row.title,
        objective: row.objective,
        status: row.status,
        lessonMarkdown: readable ? row.lesson_markdown : null,
        exampleMarkdown: readable ? row.example_markdown : null,
        exercise: readable ? row.exercise : null,
        sources: readable
          ? row.sources.sort((a, b) => a.ref.localeCompare(b.ref, "es", { numeric: true }))
          : [],
        citations: readable
          ? row.citations.map((citation) => ({ ...citation, sourceId: citation.source_id }))
          : [],
        questions: readable ? row.questions : [],
        latestResult: result,
        reinforcements,
      });
    },

    async findForWorkflow(unitId: string): Promise<WorkflowUnit | null> {
      const row = unwrap(
        await db
          .from("units")
          .select("id, course_id, position, title, objective, status, courses!inner(topic, level)")
          .eq("id", unitId)
          .maybeSingle(),
      );
      if (!row) return null;
      // Sin tipos generados, supabase-js tipa la relación como lista; PostgREST devuelve un objeto.
      const course = row.courses as unknown as WorkflowUnit["course"];
      return {
        id: row.id,
        courseId: row.course_id,
        position: row.position,
        title: row.title,
        objective: row.objective,
        status: row.status,
        course,
      };
    },

    async listByCourse(
      courseId: string,
    ): Promise<Pick<WorkflowUnit, "id" | "position" | "title" | "objective" | "status">[]> {
      return (
        unwrap(
          await db
            .from("units")
            .select("id, position, title, objective, status")
            .eq("course_id", courseId)
            .order("position"),
        ) ?? []
      );
    },

    async markGenerating(unitId: string): Promise<void> {
      unwrap(
        await db
          .from("units")
          .update({ status: "generating", revision_round: 0 })
          .eq("id", unitId)
          .in("status", PENDING),
      );
    },

    async setRevisionRound(unitId: string, round: number): Promise<void> {
      unwrap(await db.from("units").update({ revision_round: round }).eq("id", unitId));
    },

    /**
     * Guarda la lección y, al final, cambia el estado: hasta entonces el alumno no ve nada.
     * Borra antes lo que dejó un intento interrumpido, así que se puede repetir.
     */
    async saveContent(unitId: string, { status, lesson, sources, review }: UnitContent): Promise<void> {
      unwrap(await db.from("sources").delete().eq("unit_id", unitId)); // borra también las citas
      unwrap(await db.from("questions").delete().eq("unit_id", unitId)); // y opciones y respuestas

      const sourceIds = new Map(sources.map((source) => [source.ref, randomUUID() as string]));
      unwrap(
        await db
          .from("sources")
          .insert(sources.map((source) => ({ id: sourceIds.get(source.ref), unit_id: unitId, ...source }))),
      );

      const citations = lesson.citations.filter((citation) => sourceIds.has(citation.sourceRef));
      if (citations.length > 0) {
        unwrap(
          await db.from("citations").insert(
            citations.map((citation) => ({
              unit_id: unitId,
              source_id: sourceIds.get(citation.sourceRef),
              claim: citation.claim,
              excerpt: citation.excerpt,
            })),
          ),
        );
      }

      const questions = lesson.questions.map((question) => ({
        ...question,
        id: randomUUID() as string,
        optionIds: question.options.map(() => randomUUID() as string),
      }));
      unwrap(
        await db.from("questions").insert(
          questions.map((question, index) => ({
            id: question.id,
            unit_id: unitId,
            position: index + 1,
            prompt: question.prompt,
            objective: question.objective,
          })),
        ),
      );
      unwrap(
        await db.from("question_options").insert(
          questions.flatMap((question) =>
            question.options.map((label, index) => ({
              id: question.optionIds[index],
              question_id: question.id,
              position: index + 1,
              label,
            })),
          ),
        ),
      );
      unwrap(
        await db.from("question_answers").insert(
          questions.map((question) => ({
            question_id: question.id,
            correct_option_id: question.optionIds[question.correctOptionIndex],
            explanation: question.explanation,
          })),
        ),
      );

      unwrap(
        await db
          .from("units")
          .update({
            status,
            lesson_markdown: lesson.lessonMarkdown,
            example_markdown: lesson.exampleMarkdown,
            exercise: lesson.exercise,
            review_notes: review,
            error: null,
            ready_at: new Date().toISOString(),
          })
          .eq("id", unitId)
          .in("status", PENDING),
      );
    },

    async fail(unitId: string, message: string): Promise<void> {
      unwrap(
        await db
          .from("units")
          .update({ status: "failed", error: message })
          .eq("id", unitId)
          .in("status", PENDING),
      );
    },
  };
}
export type UnitRepository = ReturnType<typeof createUnitRepository>;
