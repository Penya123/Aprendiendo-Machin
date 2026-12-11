import type { ReinforcementInput, ReinforcementResult } from "../reinforcement";

/** Datos sintéticos para integrar la firma sin llamar al modelo. No son una búsqueda real. */
export const reinforcementInputExample: ReinforcementInput = {
  failedObjective: "Distinguir & para obtener una dirección de * para acceder al valor apuntado.",
  selectedOption: "*x obtiene la dirección de x; &x lee el valor de x.",
  approvedLesson: {
    lessonMarkdown: "&x obtiene la dirección de x. Con int *p = &x, *p accede al entero x y permite modificarlo mientras x siga vivo. [S1]",
    exampleMarkdown: "```c\nint x = 3;\nint *p = &x;\n*p = 5; /* x vale 5 */\n```\n[S1]",
    exercise: { prompt: "Lee x a través de p.", hints: ["p ya apunta a x."], solution: "int y = *p; [S1]" },
  },
  sources: [{
    id: "10000000-0000-4000-8000-000000000001", ref: "S1",
    title: "Evidencia sintética para la integración", url: "https://example.org/c-pointers",
    excerpts: ["The unary & operator yields the address of its operand. The unary * operator denotes indirection."],
  }],
};

/** Forma exacta que recibe Evaluación; el contenido de una llamada real puede variar. */
export const reinforcementOutputExample: ReinforcementResult = {
  reinforcement: {
    title: "Dirección y valor: & frente a *",
    contentMarkdown: "Invertiste los operadores: &x obtiene la dirección de x. Si p apunta a x, *p accede a su valor; no obtiene su dirección. [S1]",
    exercise: {
      prompt: "Dado int x = 7; completa int *p = ___; y ___ = 9; para que p apunte a x y luego x valga 9.",
      hints: ["Obtén la dirección con &.", "Accede al valor apuntado con *."],
      solution: "int *p = &x;\n*p = 9;\nAhora x vale 9. [S1]",
    },
  },
  review: { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] },
};
