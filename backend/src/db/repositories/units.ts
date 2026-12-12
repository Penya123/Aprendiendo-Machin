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
import type { ResearchedSource } from "../../agents";
import { unwrap } from "../supabase/admin";
import { createReinforcementRepository } from "./reinforcements";

export interface WorkflowUnit {
  id: string;
  courseId: string;
  position: number;
  title: string;
  objective: string;
  status: UnitStatus;
  course: { topic: string; level: CourseLevel };
}

/** Lección aprobada por el Revisor. */
export interface UnitContent {
  lesson: Lesson;
  sources: ResearchedSource[];
  review: Review;
  /** Si absorbe la siguiente lección: cuál, y el título y objetivo de la combinada. */
  merge: { absorbedUnitId: string; title: string; objective: string } | null;
}

/** needs_review solo queda en cursos anteriores, que se retoman al arrancar. */
const PENDING = ["queued", "generating", "needs_review"];
/** Solo se muestran las lecciones aprobadas: una en needs_review no pasó la revisión. */
export const isReadable = (status: UnitStatus) => status === "ready";

export function createUnitRepository(db: SupabaseClient) {
  const reinforcementRepository = createReinforcementRepository(db);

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
        ? await Promise.all([latestResult(unitId, userId), reinforcementRepository.listForUser(unitId, userId)])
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
      unwrap(await db.from("units").update({ status: "generating" }).eq("id", unitId).in("status", PENDING));
    },

    /** Progreso guardado de una lección a medias. El workflow valida su forma. */
    async loadDraft(unitId: string): Promise<unknown> {
      const row = unwrap(await db.from("unit_drafts").select("state").eq("unit_id", unitId).maybeSingle());
      return row?.state ?? null;
    },

    /** Contiene las respuestas del quiz: unit_drafts es exclusiva del servidor. */
    async saveDraft(unitId: string, state: object, revisionRound: number): Promise<void> {
      unwrap(await db.from("unit_drafts").upsert({ unit_id: unitId, state }));
      unwrap(await db.from("units").update({ revision_round: revisionRound }).eq("id", unitId));
    },

    /** Marca solo esta lección como fallida, sin cerrar el curso ni tocar la siguiente. */
    async fail(unitId: string, reason: string): Promise<boolean> {
      return unwrap(await db.rpc("fail_lesson", { p_unit_id: unitId, p_reason: reason }));
    },

    /**
     * Publica la lección aprobada en una transacción, con la fusión si la hay.
     * false si ya estaba publicada o el curso se cerró.
     */
    async publish(unitId: string, { lesson, sources, review, merge }: UnitContent): Promise<boolean> {
      return unwrap(
        await db.rpc("publish_lesson", {
          p_unit_id: unitId, p_lesson: lesson, p_sources: sources, p_review: review, p_merge: merge,
        }),
      );
    },
  };
}
export type UnitRepository = ReturnType<typeof createUnitRepository>;
