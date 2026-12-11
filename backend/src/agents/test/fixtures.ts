import type { Lesson } from "@deskathon/contracts";
import type { ResearchedSource } from "../types";
import { evidencePassages } from "../evidence";

/** Evidencia sintética exclusiva de pruebas, no citas de una fuente real. */
export const sources: ResearchedSource[] = [{
  id: "10000000-0000-4000-8000-000000000001", ref: "S1",
  title: "Manual de pruebas", url: "https://example.org/c-pointers",
  excerpts: ["The unary & operator yields the address of its operand. The unary * operator denotes indirection."],
  query: "C address dereference", retrievedAt: "2026-12-10T12:00:00.000Z",
}];

export const supportedLesson: Lesson = {
  lessonMarkdown: "El operador & obtiene la dirección de una variable. [S1] El operador * permite acceder al objeto apuntado si el puntero es válido. [S1]",
  exampleMarkdown: "```c\nint x = 3;\nint *p = &x;\n*p = 5; /* ahora x vale 5 */\n```\n[S1]",
  exercise: { prompt: "Lee x a través de p.", hints: ["Usa *p con un puntero válido."], solution: "int y = *p; [S1]" },
  citations: [
    { sourceRef: "S1", claim: "& obtiene la dirección de su operando.", excerpt: "The unary & operator yields the address of its operand." },
    { sourceRef: "S1", claim: "* realiza indirección.", excerpt: "The unary * operator denotes indirection." },
  ],
  questions: [{ prompt: "¿Qué obtiene &x?", objective: "Obtener la dirección de x.",
    options: ["La dirección de x", "El valor de x"], correctOptionIndex: 0,
    explanation: "El operador & obtiene la dirección. [S1]" }],
};

/** Forma interna seleccionada por el modelo; la app resuelve los IDs al contrato público. */
export function draftOutput(lesson: Lesson, fromSources = sources) {
  return { ...lesson, citations: lesson.citations.map(({ sourceRef, claim, excerpt }) => {
    const source = fromSources.find((source) => source.ref === sourceRef);
    const index = source ? evidencePassages(source).indexOf(excerpt) : -1;
    return { sourceRef, claim, excerptId: `E${index + 1}` };
  }) };
}
