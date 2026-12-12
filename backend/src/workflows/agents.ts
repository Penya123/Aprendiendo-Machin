import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Reinforcement, Review } from "@deskathon/contracts";
import { planFixture } from "@deskathon/contracts/fixtures";
import {
  generarRefuerzo,
  investigarLeccion,
  investigarTemario,
  planearCurso,
  redactarLeccion,
  redactarRefuerzo,
  revisarLeccion,
  revisarRefuerzo,
  type AgentOptions,
  type ReinforcementInput,
  type ReinforcementResult,
} from "../agents";

/** Agentes que usa el workflow. Las firmas son las del módulo backend/src/agents. */
export interface Agents {
  investigarTemario: typeof investigarTemario;
  /** El modelo decide entre 1 y 20 unidades a partir de las fuentes. */
  planear: typeof planearCurso;
  investigar: typeof investigarLeccion;
  redactar: typeof redactarLeccion;
  revisar: typeof revisarLeccion;
  reforzar: typeof generarRefuerzo;
  /** Corrige una práctica rechazada y la vuelve a revisar. */
  corregirRefuerzo: typeof corregirRefuerzo;
}

async function corregirRefuerzo(
  { previousReinforcement, review, ...input }: ReinforcementInput & {
    previousReinforcement: Reinforcement;
    review: Review;
  },
  options: AgentOptions = {},
): Promise<ReinforcementResult> {
  const reinforcement = await redactarRefuerzo({ ...input, previousReinforcement, review }, options);
  return { reinforcement, review: await revisarRefuerzo({ ...input, reinforcement }, options) };
}

/** Planificación, búsqueda, redacción y revisión reales. */
export function createRealAgents(): Agents {
  if (!process.env.AI_GATEWAY_API_KEY?.trim()) {
    throw new Error("AGENTS=real necesita AI_GATEWAY_API_KEY en backend/.env");
  }
  return {
    investigarTemario,
    planear: planearCurso,
    investigar: investigarLeccion,
    redactar: redactarLeccion,
    revisar: revisarLeccion,
    reforzar: generarRefuerzo,
    corregirRefuerzo,
  };
}

/**
 * Agentes simulados: no llaman a ningún modelo ni buscan en la web.
 * Sirven para probar la API, la cola y la persistencia. No usarlos en la grabación.
 */
export function createMockAgents({ delayMs = 1200 } = {}): Agents {
  const mock: Agents = {
    async investigarTemario({ topic, level = "beginner" }) {
      return mock.investigar({ topic, level, title: "Temario y prerrequisitos", objective: `Delimitar ${topic} para nivel ${level}.` });
    },
    async planear({ topic, level = "beginner" }) {
      await sleep(delayMs);
      if (/puntero/i.test(topic) && level === "beginner") return planFixture;
      const lessonCount = /operador|\?$/.test(topic.toLowerCase()) ? 1 : /estad[ií]stica|materia/i.test(topic) ? 6 : 3;
      return {
        title: `Introducción a ${topic}`,
        summary: `Minicurso simulado sobre ${topic}.`,
        units: Array.from({ length: lessonCount }, (_, index) => ({
          title: `Parte ${index + 1} de ${topic}`,
          objective: `Explicar la parte ${index + 1} de ${topic}`,
        })),
      };
    },

    async investigar({ topic, title }) {
      await sleep(delayMs);
      const search = encodeURIComponent(topic);
      return {
        searchIds: ["simulada"],
        sources: [
          { name: "Wikipedia", url: `https://es.wikipedia.org/w/index.php?search=${search}` },
          { name: "Wikilibros", url: `https://es.wikibooks.org/w/index.php?search=${search}` },
        ].map(({ name, url }, index) => ({
          id: randomUUID(),
          ref: `S${index + 1}`,
          title: `[Simulada] ${name}: ${topic}`,
          url,
          excerpts: [`[Texto simulado] Fragmento de ${name}.`],
          query: `${topic} ${title}`,
          retrievedAt: new Date().toISOString(),
        })),
      };
    },

    async redactar({ title, objective, sources }) {
      await sleep(delayMs);
      const refs = sources.map((source) => `[${source.ref}]`).join(" ");
      return {
        lessonMarkdown: `*Contenido simulado.*\n\n## ${title}\n\n${objective} ${refs}.\n`,
        exampleMarkdown: `Ejemplo simulado de **${title}**.`,
        exercise: {
          prompt: `Con tus palabras: ${objective}.`,
          hints: ["Relee la lección."],
          solution: "Respuesta modelo simulada.",
        },
        citations: sources.map((source) => ({
          sourceRef: source.ref,
          claim: `Afirmación simulada respaldada por ${source.ref}.`,
          excerpt: source.excerpts[0]!,
        })),
        questions: [
          {
            prompt: "Pregunta simulada: ¿cuál es el objetivo de esta lección?",
            objective,
            options: ["Ninguno", objective, "Memorizar fechas"],
            correctOptionIndex: 1,
            explanation: `El objetivo es: ${objective}.`,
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

    async revisar() {
      await sleep(delayMs);
      return { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] };
    },

    async reforzar({ failedObjective, selectedOption }) {
      await sleep(delayMs);
      return {
        reinforcement: {
          title: `[Simulada] Práctica: ${failedObjective}`,
          contentMarkdown: `*Contenido simulado.* Repasa ${failedObjective}. Elegiste: ${selectedOption}.`,
          exercise: { prompt: `Explica: ${failedObjective}.`, hints: ["Relee la lección."], solution: "Solución simulada." },
        },
        review: { approved: true, needsMoreEvidence: false, missingEvidence: null, corrections: [] },
      };
    },

    corregirRefuerzo: (input) => mock.reforzar(input),
  };
  return mock;
}
