import type { Lesson, Review } from "@deskathon/contracts";
import type { ResearchedSource } from "./types";

/** Pasajes continuos de la evidencia original, sin reconstruir ni normalizar su texto. */
export function evidencePassages(source: ResearchedSource): string[] {
  const passages = new Set<string>();
  for (const excerpt of source.excerpts) {
    for (const paragraph of excerpt.split(/\n\s*\n/)) {
      const text = paragraph.trim();
      if (!text) continue;
      passages.add(text);
      for (const sentence of text.split(/(?<=[.!?])\s+/)) {
        if (sentence.trim()) passages.add(sentence.trim());
      }
    }
  }
  return [...passages];
}

/** Comprueba procedencia literal; el Revisor decide el respaldo semántico. */
export function citationProblems(lesson: Lesson, sources: ResearchedSource[]): Review["corrections"] {
  const problems: Review["corrections"] = [];
  const byRef = new Map(sources.map((source) => [source.ref, source]));
  const content = [
    lesson.lessonMarkdown, lesson.exampleMarkdown,
    lesson.exercise.prompt, ...lesson.exercise.hints, lesson.exercise.solution,
    ...lesson.questions.flatMap((question) => [question.prompt, ...question.options, question.explanation]),
  ].join("\n");
  const markers = new Set([...content.matchAll(/\[(S[\w-]*)\]/g)].map((match) => match[1]!));
  const cited = new Set(lesson.citations.map((citation) => citation.sourceRef));
  for (const citation of lesson.citations) {
    const source = byRef.get(citation.sourceRef);
    let issue: string | null = null;
    if (!source) issue = `La cita ${citation.sourceRef} no pertenece a las fuentes de esta unidad.`;
    else if (!source.excerpts.some((excerpt) => excerpt.includes(citation.excerpt))) {
      issue = `El fragmento de ${citation.sourceRef} no aparece literalmente en la evidencia recuperada.`;
    } else if (!markers.has(citation.sourceRef)) {
      issue = `La cita ${citation.sourceRef} no tiene marcador en el contenido.`;
    }
    if (issue) problems.push({ target: "citations", excerpt: citation.claim, issue,
      suggestion: "Usa una fuente recibida, un fragmento literal continuo y su marcador [S1] en el contenido." });
  }
  for (const marker of markers) {
    if (!byRef.has(marker) || !cited.has(marker)) {
      problems.push({ target: "citations", excerpt: null, issue: `El marcador [${marker}] no tiene fuente y cita válidas.`,
        suggestion: "Vincula el marcador a una cita y una fuente recibida para esta unidad." });
    }
  }
  return problems;
}

export class LessonEvidenceError extends Error {
  constructor(
    public readonly corrections: Review["corrections"],
    public readonly lesson: Lesson,
  ) {
    super(`La lección contiene citas inválidas: ${corrections.map((item) => item.issue).join(" ")}`);
    this.name = "LessonEvidenceError";
  }
}
