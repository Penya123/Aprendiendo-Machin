import type { WorkflowAgent, WorkflowStep } from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "../supabase/admin";

export interface NewEvent {
  courseId: string;
  unitId?: string;
  reinforcementId?: string;
  agent: WorkflowAgent;
  step: WorkflowStep;
  /** Texto corto que ve el alumno. Sin razonamiento del modelo ni errores técnicos. */
  message: string;
}

const MAX_EVENTS = 50;

export function createEventRepository(db: SupabaseClient) {
  return {
    /** Un evento perdido no debe detener la generación: si falla, solo se registra. */
    async add(event: NewEvent): Promise<void> {
      const { error } = await db.from("workflow_events").insert({
        course_id: event.courseId,
        unit_id: event.unitId ?? null,
        reinforcement_id: event.reinforcementId ?? null,
        agent: event.agent,
        step: event.step,
        message: event.message,
      });
      if (error) console.error("No se pudo guardar el evento:", error.message);
    },

    async listRecent(courseId: string) {
      const rows = unwrap(
        await db
          .from("workflow_events")
          .select("id, unit_id, agent, step, message, created_at")
          .eq("course_id", courseId)
          .order("id", { ascending: false })
          .limit(MAX_EVENTS),
      );
      return (rows ?? []).reverse().map((row) => ({
        id: row.id,
        unitId: row.unit_id,
        agent: row.agent,
        step: row.step,
        message: row.message,
        createdAt: row.created_at,
      }));
    },
  };
}
export type EventRepository = ReturnType<typeof createEventRepository>;
