import type { Exercise } from "../contracts";

/** Forma interna de los datos de ejemplo del modo demo (no es parte del contrato). */
export interface FixtureQuestion {
  prompt: string;
  objective: string;
  options: string[];
  /** Índice (desde 0) de la opción correcta. Solo existe en el modo demo. */
  correct: number;
  explanation: string;
}

export interface FixtureUnit {
  title: string;
  objective: string;
  lessonMarkdown: string;
  exampleMarkdown: string;
  exercise: Exercise;
  sources: { ref: string; title: string; url: string; excerpts: string[] }[];
  citations: { sourceRef: string; claim: string; excerpt: string }[];
  questions: FixtureQuestion[];
}

export interface FixtureReinforcement {
  title: string;
  contentMarkdown: string;
  exercise: Exercise;
}

export interface FixtureCourse {
  title: string;
  summary: string;
  units: FixtureUnit[];
  reinforcement: (objective: string, unit: FixtureUnit) => FixtureReinforcement;
}
