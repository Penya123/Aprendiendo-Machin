import type { Citation, GetUnitResponse, Source } from "./api";
import type { Exercise } from "./schemas";

/** Archivo portátil v1. Las referencias sustituyen a los ID de la base de datos. */
export interface DeskaCourse {
  format: "aprendiendo-machin";
  version: 1;
  demo: boolean;
  title: string;
  callNumber: string;
  lessons: DeskaLesson[];
}

export interface DeskaLesson extends Pick<GetUnitResponse, "position" | "title" | "objective"> {
  lessonMarkdown: string;
  exampleMarkdown: string;
  exercise: Exercise;
  sources: Pick<Source, "ref" | "title" | "url">[];
  citations: (Pick<Citation, "claim" | "excerpt"> & { ref: string })[];
}
