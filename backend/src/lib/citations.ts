import type { Lesson } from "@deskathon/contracts";

/** Referencias de la lección, en citas o como [S1] en el texto, que no son fuentes de la unidad. */
export function findUnknownRefs(lesson: Lesson, sources: { ref: string }[]): string[] {
  const known = new Set(sources.map((source) => source.ref));
  const inText = [...`${lesson.lessonMarkdown}\n${lesson.exampleMarkdown}`.matchAll(/\[(S\d{1,3})\]/g)];
  const used = [...lesson.citations.map((citation) => citation.sourceRef), ...inText.map((match) => match[1]!)];
  return [...new Set(used)].filter((ref) => !known.has(ref));
}
