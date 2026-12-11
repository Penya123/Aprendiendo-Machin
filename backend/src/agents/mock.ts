import { setTimeout as sleep } from "node:timers/promises";
import { planFixture } from "@deskathon/contracts/fixtures";
import type { Agents } from "./types";

/**
 * Agentes simulados: no llaman a ningún modelo ni buscan en la web.
 * Sirven para probar la API, la cola y la persistencia. No usarlos en la grabación.
 */
export function createMockAgents({ delayMs = 1200 } = {}): Agents {
  return {
    async plan({ topic, lessonCount }) {
      await sleep(delayMs);
      if (/puntero/i.test(topic) && lessonCount === planFixture.units.length) return planFixture;
      return {
        title: `Introducción a ${topic}`,
        summary: `Minicurso simulado sobre ${topic}.`,
        units: Array.from({ length: lessonCount }, (_, index) => ({
          title: `Parte ${index + 1} de ${topic}`,
          objective: `Explicar la parte ${index + 1} de ${topic}`,
        })),
      };
    },

    async research({ unit }) {
      await sleep(delayMs);
      const query = `${unit.topic} ${unit.title}`;
      return {
        query,
        results: [
          {
            title: `[Simulada] Wikipedia: ${unit.topic}`,
            url: `https://es.wikipedia.org/w/index.php?search=${encodeURIComponent(unit.topic)}`,
            excerpts: ["[Texto simulado] Fragmento que respaldaría la idea central."],
          },
          {
            title: `[Simulada] Wikilibros: ${unit.topic}`,
            url: `https://es.wikibooks.org/w/index.php?search=${encodeURIComponent(unit.topic)}`,
            excerpts: ["[Texto simulado] Fragmento que respaldaría el ejemplo."],
          },
        ],
      };
    },

    async draft({ unit, sources }) {
      await sleep(delayMs);
      return {
        lessonMarkdown: `*Contenido simulado.*\n\n## ${unit.title}\n\n${unit.objective} ${sources
          .map((source) => `[${source.ref}]`)
          .join(" ")}.\n`,
        exampleMarkdown: `Ejemplo simulado de **${unit.title}**.`,
        exercise: {
          prompt: `Con tus palabras: ${unit.objective}.`,
          hints: ["Relee la lección."],
          solution: "Respuesta modelo simulada.",
        },
        citations: sources.map((source) => ({
          sourceRef: source.ref,
          claim: `Afirmación simulada respaldada por ${source.ref}.`,
          excerpt: source.excerpts[0] ?? "Sin fragmento",
        })),
        questions: [
          {
            prompt: "Pregunta simulada: ¿cuál es el objetivo de esta lección?",
            objective: unit.objective,
            options: ["Ninguno", unit.objective, "Memorizar fechas"],
            correctOptionIndex: 1,
            explanation: `El objetivo es: ${unit.objective}.`,
          },
          {
            prompt: "Pregunta simulada: ¿en qué se apoya la lección?",
            objective: "Reconocer las fuentes de la lección",
            options: ["En sus fuentes", "En nada"],
            correctOptionIndex: 0,
            explanation: "Cada afirmación cita una fuente.",
          },
        ],
      };
    },

    async review() {
      await sleep(delayMs);
      return { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
    },
  };
}
