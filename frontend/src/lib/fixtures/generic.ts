import type { FixtureCourse, FixtureUnit } from "./types";
import type { CourseLevel } from "../contracts";
import type { Plan } from "@deskathon/contracts";
import { LEVEL_LABEL } from "../status";

/**
 * Plantilla para cualquier tema en modo demo. Solo sirve para revisar la interfaz:
 * el contenido real lo generan los agentes del backend.
 */
export function genericCourse(topic: string, level: CourseLevel = "beginner", outline?: Plan): FixtureCourse {
  const unit = (position: number, title: string, objective: string): FixtureUnit => ({
    title,
    objective,
    lessonMarkdown: `*Contenido de ejemplo del modo demo. Con el backend conectado, esta lección la redacta el agente Diseñador a partir de fuentes reales.*

## Idea central

Esta lección presenta **${title.toLowerCase()}** dentro del tema «${topic}». Cada afirmación importante se respalda con una fuente recuperada por el Investigador [S1].

## Puntos clave

1. Definición y vocabulario básico.
2. Un ejemplo trabajado paso a paso.
3. Errores frecuentes y cómo evitarlos [S2].
`,
    exampleMarkdown: `Un ejemplo concreto de **${title.toLowerCase()}** aparecerá aquí, con cada paso explicado.`,
    exercise: {
      prompt: `Describe con tus palabras ${objective.charAt(0).toLowerCase()}${objective.slice(1)}`,
      hints: ["Relee la sección «Idea central».", "Apóyate en el ejemplo."],
      solution: "Una respuesta modelo aparecerá aquí cuando el contenido sea generado por los agentes.",
    },
    sources: [
      {
        ref: "S1",
        title: `Wikipedia — ${topic}`,
        url: `https://es.wikipedia.org/w/index.php?search=${encodeURIComponent(topic)}`,
        excerpts: ["Fragmento de ejemplo: el Investigador guarda aquí el texto que respalda la lección."],
      },
      {
        ref: "S2",
        title: `Búsqueda académica — ${topic}`,
        url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}`,
        excerpts: ["Fragmento de ejemplo de una segunda fuente."],
      },
    ],
    citations: [
      {
        sourceRef: "S1",
        claim: `La lección ${position} se apoya en una definición verificable del tema.`,
        excerpt: "Fragmento de ejemplo: el Investigador guarda aquí el texto que respalda la lección.",
      },
    ],
    questions: [
      {
        prompt: `¿Cuál es el objetivo de la lección «${title}»?`,
        objective,
        options: [objective, "Memorizar fechas sin contexto", "Ninguno: es una lección de repaso"],
        correct: 0,
        explanation: `El objetivo declarado de la lección es: ${objective}`,
      },
    ],
  });

  return {
    title: outline?.title ?? `Introducción a ${topic}`,
    summary: outline?.summary ?? `Curso de ejemplo sobre ${topic}. Nivel: ${LEVEL_LABEL[level]}. (Modo demo.)`,
    units: outline ? outline.units.map(({ title, objective }, index) => unit(index + 1, title, objective)) : level === "beginner" ? [
      unit(1, "Conceptos fundamentales", `Identificar los conceptos fundamentales de ${topic}.`),
      unit(2, "Aplicación práctica", `Aplicar ${topic} en un caso sencillo.`),
      unit(3, "Errores frecuentes", `Reconocer y corregir errores frecuentes en ${topic}.`),
    ] : level === "intermediate" ? [
      unit(1, "Conectar los conceptos", `Relacionar los conceptos de ${topic} para resolver problemas.`),
      unit(2, "Aplicaciones con condiciones", `Aplicar ${topic} justificando las condiciones del procedimiento.`),
      unit(3, "Comparar métodos", `Comparar dos métodos para resolver un problema de ${topic}.`),
    ] : [
      unit(1, "Supuestos y límites", `Analizar los supuestos y límites de ${topic}.`),
      unit(2, "Casos complejos", `Resolver un caso complejo de ${topic} justificando cada decisión.`),
      unit(3, "Evaluación crítica", `Evaluar críticamente un resultado de ${topic} y sus limitaciones.`),
    ],
    reinforcement: (objective, u) => ({
      title: `Repaso guiado: ${objective}`,
      contentMarkdown: `*Contenido de ejemplo del modo demo.*\n\nRepasemos **${u.title.toLowerCase()}** con otro enfoque: primero la idea en una frase, luego un ejemplo distinto al de la lección y, al final, una comprobación rápida.`,
      exercise: {
        prompt: `Explica en dos frases cómo lograrías: ${objective}`,
        hints: ["Empieza por la definición.", "Añade un ejemplo propio."],
        solution: "Una respuesta modelo aparecerá aquí cuando el refuerzo lo genere el agente.",
      },
    }),
  };
}
