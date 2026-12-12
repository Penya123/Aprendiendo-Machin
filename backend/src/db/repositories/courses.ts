import {
  planSchema,
  getCourseResponseSchema,
  type CourseLevel,
  type CourseStatus,
  type GetCourseResponse,
  type Plan,
  type UnitStatus,
} from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sourcesSchema, type LessonResearch } from "../../agents/types";
import { unwrap } from "../supabase/admin";
import { createEventRepository } from "./events";

export interface WorkflowCourse {
  id: string;
  topic: string;
  level: CourseLevel;
  lessonCount: number | null;
  status: CourseStatus;
}

const PENDING = ["queued", "generating"];

export function createCourseRepository(db: SupabaseClient) {
  const events = createEventRepository(db);

  return {
    async create(userId: string, topic: string, level: CourseLevel = "beginner"): Promise<string> {
      const row = unwrap(
        await db.from("courses").insert({ user_id: userId, topic, level }).select("id").single(),
      );
      return row!.id;
    },

    async setRunId(courseId: string, runId: string): Promise<void> {
      unwrap(await db.from("courses").update({ workflow_run_id: runId }).eq("id", courseId));
    },

    /** null si no existe o pertenece a otro usuario. */
    async getForUser(courseId: string, userId: string): Promise<GetCourseResponse | null> {
      const row = unwrap(
        await db
          .from("courses")
          .select(
            "id, topic, title, summary, level, lesson_count, status, error, created_at, units(id, position, title, objective, status)",
          )
          .eq("id", courseId)
          .eq("user_id", userId)
          .order("position", { referencedTable: "units" })
          .maybeSingle(),
      );
      if (!row) return null;
      return getCourseResponseSchema.parse({
        id: row.id,
        topic: row.topic,
        title: row.title,
        summary: row.summary,
        level: row.level,
        lessonCount: row.lesson_count,
        status: row.status,
        error: row.error,
        units: row.units,
        events: await events.listRecent(courseId),
        createdAt: row.created_at,
      });
    },

    async findForWorkflow(courseId: string): Promise<WorkflowCourse | null> {
      const row = unwrap(
        await db
          .from("courses")
          .select("id, topic, level, lesson_count, status")
          .eq("id", courseId)
          .maybeSingle(),
      );
      return (
        row && {
          id: row.id,
          topic: row.topic,
          level: row.level,
          lessonCount: row.lesson_count,
          status: row.status,
        }
      );
    },

    async markGenerating(courseId: string): Promise<void> {
      unwrap(
        await db.from("courses").update({ status: "generating" }).eq("id", courseId).in("status", PENDING),
      );
    },

    /** Una transacción: el primer índice gana; un reintento no lo mezcla con otro. */
    async savePlan(courseId: string, plan: Plan, research: LessonResearch | null = null): Promise<void> {
      unwrap(await db.rpc("save_course_plan_with_evidence", {
        p_course_id: courseId, p_plan: planSchema.parse(plan), p_first_research: research,
      }));
    },

    /** La investigación inicial sobrevive a un 429 o reinicio durante la planificación. */
    async loadResearch(courseId: string): Promise<LessonResearch | null> {
      const row = unwrap(await db.from("course_research").select("research").eq("course_id", courseId).maybeSingle());
      if (!row) return null;
      return { searchIds: row.research.searchIds, sources: sourcesSchema.parse(row.research.sources) };
    },

    async saveResearch(courseId: string, research: LessonResearch): Promise<void> {
      unwrap(await db.from("course_research").upsert({ course_id: courseId, research }));
    },

    /** Cierra el curso con error, junto con las unidades que seguían pendientes. */
    async fail(courseId: string, message: string): Promise<void> {
      unwrap(
        await db.from("units").update({ status: "failed" }).eq("course_id", courseId).in("status", PENDING),
      );
      unwrap(
        await db
          .from("courses")
          .update({ status: "failed", error: message })
          .eq("id", courseId)
          .in("status", PENDING),
      );
    },

    /**
     * Una lección agotó sus intentos: registra el motivo, conserva las aprobadas y saca de la
     * generación a las posteriores, en una transacción. null si no había nada que cerrar.
     */
    async close(courseId: string, unitId: string, reason: string): Promise<CourseStatus | null> {
      return unwrap(
        await db.rpc("close_course", { p_course_id: courseId, p_unit_id: unitId, p_reason: reason }),
      );
    },

    /** Reabre los cursos de esta cola que terminaron con lecciones rechazadas. */
    async reopenRejected(runIdPrefix: string): Promise<string[]> {
      return unwrap(await db.rpc("reopen_rejected_courses", { p_run_prefix: runIdPrefix })) ?? [];
    },

    /**
     * Cierra el curso si ya no quedan unidades pendientes y devuelve su estado final.
     * null si sigue en proceso o si otra unidad ya lo cerró.
     */
    async settle(courseId: string): Promise<CourseStatus | null> {
      const course = unwrap(
        await db.from("courses").select("plan_objectives, units(status, objectives)").eq("id", courseId).maybeSingle(),
      );
      const status = course && finalStatus(course.units, course.plan_objectives ?? []);
      if (!status) return null;
      const closed = unwrap(
        await db
          .from("courses")
          .update({
            status,
            error: status === "failed" ? "No se pudo generar ninguna lección. Inténtalo de nuevo." : null,
          })
          .eq("id", courseId)
          .in("status", PENDING)
          .select("id"),
      );
      return closed && closed.length > 0 ? status : null;
    },

    /** Cursos a medias cuyos trabajos encoló la cola con ese prefijo. */
    async listInterrupted(runIdPrefix: string): Promise<string[]> {
      const rows = unwrap(
        await db.from("courses").select("id").like("workflow_run_id", `${runIdPrefix}%`).in("status", PENDING),
      );
      return (rows ?? []).map((row) => row.id);
    },
  };
}
export type CourseRepository = ReturnType<typeof createCourseRepository>;

/**
 * Estado del curso según sus unidades, o null si alguna sigue pendiente. Solo está completo si las
 * lecciones aprobadas cubren todos los objetivos del plan; una fusionada cubre varios.
 */
export function finalStatus(
  units: { status: UnitStatus; objectives: string[] }[],
  planObjectives: string[],
): CourseStatus | null {
  if (units.length === 0 || units.some(({ status }) => status !== "ready" && status !== "failed")) return null;
  const approved = units.filter((unit) => unit.status === "ready");
  if (approved.length === 0) return "failed";
  const covered = new Set(approved.flatMap((unit) => unit.objectives));
  return approved.length === units.length && planObjectives.every((objective) => covered.has(objective))
    ? "ready"
    : "partial";
}
