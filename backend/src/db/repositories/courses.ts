import {
  getCourseResponseSchema,
  type CourseLevel,
  type CourseStatus,
  type GetCourseResponse,
  type Plan,
  type UnitStatus,
} from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "../supabase/admin";
import { createEventRepository } from "./events";

export interface WorkflowCourse {
  id: string;
  topic: string;
  level: CourseLevel;
  lessonCount: number;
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

    /** Guarda el índice. Repetirlo no duplica las unidades que ya existen. */
    async savePlan(courseId: string, plan: Plan): Promise<void> {
      unwrap(
        await db.from("courses").update({ title: plan.title, summary: plan.summary }).eq("id", courseId),
      );
      unwrap(
        await db.from("units").upsert(
          plan.units.map((unit, index) => ({
            course_id: courseId,
            position: index + 1,
            title: unit.title,
            objective: unit.objective,
          })),
          { onConflict: "course_id,position", ignoreDuplicates: true },
        ),
      );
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
     * Cierra el curso si ya no quedan unidades pendientes y devuelve su estado final.
     * null si sigue en proceso o si otra unidad ya lo cerró.
     */
    async settle(courseId: string): Promise<CourseStatus | null> {
      const units = unwrap(await db.from("units").select("status").eq("course_id", courseId));
      const status = finalStatus((units ?? []).map((unit) => unit.status));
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

/** Estado del curso según sus unidades, o null si alguna sigue pendiente. */
export function finalStatus(units: UnitStatus[]): CourseStatus | null {
  if (units.length === 0 || units.some((status) => PENDING.includes(status))) return null;
  if (units.every((status) => status === "ready")) return "ready";
  if (units.every((status) => status === "failed")) return "failed";
  return "partial";
}
