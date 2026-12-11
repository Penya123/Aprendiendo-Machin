import type { CourseLevel, Lesson, Plan, Review } from "@deskathon/contracts";

export interface AgentSource {
  ref: string;
  title: string;
  url: string;
  excerpts: string[];
}

export interface UnitContext {
  topic: string;
  level: CourseLevel;
  title: string;
  objective: string;
  /** Títulos del índice completo, para no repetir contenido entre lecciones. */
  outline: string[];
}

/** Lo que el workflow necesita de los agentes. Las salidas se validan con los esquemas de contracts. */
export interface Agents {
  /** Diseñador. Debe devolver exactamente lessonCount unidades. */
  plan(input: { topic: string; level: CourseLevel; lessonCount: number }): Promise<Plan>;

  /** Investigador. Una búsqueda real; la app asigna después los ref (S1, S2…). */
  research(input: {
    unit: UnitContext;
    /** Qué evidencia faltó según el Revisor, o null en la primera búsqueda. */
    missingEvidence: string | null;
  }): Promise<{ query: string; results: Omit<AgentSource, "ref">[] }>;

  /** Diseñador. Solo puede citar los ref de sources. */
  draft(input: {
    unit: UnitContext;
    sources: AgentSource[];
    /** Borrador anterior y sus correcciones, o null en la primera redacción. */
    revision: { draft: Lesson; review: Review } | null;
  }): Promise<Lesson>;

  /** Revisor. */
  review(input: { unit: UnitContext; draft: Lesson; sources: AgentSource[] }): Promise<Review>;
}
