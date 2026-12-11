import type {
  Exercise,
  Reinforcement,
  ReinforcementView,
  Review,
  Source,
  UnitStatus,
} from "@deskathon/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "../supabase/admin";

const PENDING = ["queued", "generating"];
const VIEW_COLUMNS = "id, objective, status, title, content_markdown, exercise";

/** Lo que necesita el workflow. Todo sale de la base de datos, nunca del navegador. */
export interface WorkflowReinforcement {
  id: string;
  courseId: string;
  unitId: string;
  objective: string;
  status: UnitStatus;
  /** Texto de la opción que eligió el alumno. */
  selectedOption: string;
  unit: {
    position: number;
    status: UnitStatus;
    lessonMarkdown: string;
    exampleMarkdown: string;
    exercise: Exercise;
    sources: Source[];
  };
}

export interface ReinforcementRequest {
  userId: string;
  courseId: string;
  unitId: string;
  failures: { objective: string; attemptId: string }[];
}

export function createReinforcementRepository(db: SupabaseClient) {
  return {
    /** Prácticas del alumno en una unidad. */
    async listForUser(unitId: string, userId: string): Promise<ReinforcementView[]> {
      const rows = unwrap(
        await db
          .from("reinforcements")
          .select(VIEW_COLUMNS)
          .eq("unit_id", unitId)
          .eq("user_id", userId)
          .order("created_at"),
      );
      return (rows ?? []).map(toView);
    },

    /**
     * Deja una fila por objetivo fallado. Las prácticas que ya existen se reutilizan;
     * las que fallaron vuelven a la cola. toGenerate trae solo las que debe encolar esta
     * petición, aunque lleguen dos a la vez.
     */
    async request({ userId, courseId, unitId, failures }: ReinforcementRequest): Promise<{
      views: ReinforcementView[];
      toGenerate: string[];
    }> {
      const created = unwrap(
        await db
          .from("reinforcements")
          .upsert(
            failures.map(({ objective, attemptId }) => ({
              user_id: userId,
              course_id: courseId,
              unit_id: unitId,
              attempt_id: attemptId,
              objective,
            })),
            { onConflict: "user_id,unit_id,objective", ignoreDuplicates: true },
          )
          .select("id"),
      );
      const toGenerate = (created ?? []).map((row) => row.id as string);

      const attemptByObjective = new Map(failures.map((failure) => [failure.objective, failure.attemptId]));
      const mine = async () =>
        (
          unwrap(
            await db.from("reinforcements").select(VIEW_COLUMNS).eq("unit_id", unitId).eq("user_id", userId),
          ) ?? []
        ).filter((row) => attemptByObjective.has(row.objective));

      let rows = await mine();
      const failed = rows.filter((row) => row.status === "failed");
      for (const row of failed) {
        const reopened = unwrap(
          await db
            .from("reinforcements")
            .update({ status: "queued", attempt_id: attemptByObjective.get(row.objective), error: null })
            .eq("id", row.id)
            .eq("status", "failed")
            .select("id"),
        );
        if (reopened?.length) toGenerate.push(row.id);
      }
      if (failed.length > 0) rows = await mine();

      // En el orden del quiz.
      const order = [...attemptByObjective.keys()];
      rows.sort((a, b) => order.indexOf(a.objective) - order.indexOf(b.objective));
      return { views: rows.map(toView), toGenerate };
    },

    async findForWorkflow(id: string): Promise<WorkflowReinforcement | null> {
      const row = unwrap(
        await db
          .from("reinforcements")
          .select("id, course_id, unit_id, attempt_id, objective, status")
          .eq("id", id)
          .maybeSingle(),
      );
      if (!row) return null;

      const unit = unwrap(
        await db
          .from("units")
          .select("position, status, lesson_markdown, example_markdown, exercise, sources(id, ref, title, url, excerpts)")
          .eq("id", row.unit_id)
          .single(),
      )!;
      const attempt = row.attempt_id
        ? unwrap(
            await db.from("quiz_attempts").select("selected_option_id").eq("id", row.attempt_id).maybeSingle(),
          )
        : null;
      const option = attempt
        ? unwrap(
            await db.from("question_options").select("label").eq("id", attempt.selected_option_id).maybeSingle(),
          )
        : null;
      return {
        id: row.id,
        courseId: row.course_id,
        unitId: row.unit_id,
        objective: row.objective,
        status: row.status,
        selectedOption: option?.label ?? "", // vacío: el agente lo rechaza y la práctica queda en failed
        unit: {
          position: unit.position,
          status: unit.status,
          lessonMarkdown: unit.lesson_markdown,
          exampleMarkdown: unit.example_markdown,
          exercise: unit.exercise,
          sources: unit.sources,
        },
      };
    },

    async markGenerating(id: string): Promise<void> {
      unwrap(await db.from("reinforcements").update({ status: "generating" }).eq("id", id).in("status", PENDING));
    },

    async saveContent(
      id: string,
      { status, reinforcement, review }: {
        status: "ready" | "needs_review";
        reinforcement: Reinforcement;
        review: Review;
      },
    ): Promise<void> {
      unwrap(
        await db
          .from("reinforcements")
          .update({
            status,
            title: reinforcement.title,
            content_markdown: reinforcement.contentMarkdown,
            exercise: reinforcement.exercise,
            review_notes: review,
            error: null,
          })
          .eq("id", id)
          .in("status", PENDING),
      );
    },

    async fail(id: string, message: string): Promise<void> {
      unwrap(
        await db
          .from("reinforcements")
          .update({ status: "failed", error: message })
          .eq("id", id)
          .in("status", PENDING),
      );
    },

    /** Prácticas a medias de los cursos que encoló la cola con ese prefijo. */
    async listInterrupted(runIdPrefix: string): Promise<string[]> {
      const rows = unwrap(
        await db
          .from("reinforcements")
          .select("id, courses!inner(workflow_run_id)")
          .like("courses.workflow_run_id", `${runIdPrefix}%`)
          .in("status", PENDING),
      );
      return (rows ?? []).map((row) => row.id);
    },
  };
}
export type ReinforcementRepository = ReturnType<typeof createReinforcementRepository>;

interface ReinforcementRow {
  id: string;
  objective: string;
  status: UnitStatus;
  title: string | null;
  content_markdown: string | null;
  exercise: Exercise | null;
}

function toView(row: ReinforcementRow): ReinforcementView {
  // Las prácticas en needs_review sí se muestran, con aviso.
  const readable = row.status === "ready" || row.status === "needs_review";
  return {
    id: row.id,
    objective: row.objective,
    status: row.status,
    title: readable ? row.title : null,
    contentMarkdown: readable ? row.content_markdown : null,
    exercise: readable ? row.exercise : null,
  };
}
