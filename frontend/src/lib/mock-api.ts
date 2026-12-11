"use client";

/**
 * API simulada para el modo demo (sin NEXT_PUBLIC_API_URL).
 *
 * Imita el contrato de AGENTS.md: la generación avanza con el tiempo (índice → lección 1 → 2 → 3),
 * el quiz se califica y, ante un error, aparece una práctica de refuerzo. El estado se guarda en
 * localStorage para que recargar conserve el curso y el intento, como en el recorrido de entrega.
 */

import { ApiError } from "./api-error";
import type {
  CourseResponse,
  CourseStatus,
  CreateCourseResponse,
  QuizAttemptRequest,
  QuizAttemptResponse,
  Reinforcement,
  ReinforcementStatus,
  UnitResponse,
  UnitStatus,
  WorkflowEvent,
} from "./contracts";
import { genericCourse } from "./fixtures/generic";
import { punterosEnC } from "./fixtures/punteros-en-c";
import type { FixtureCourse } from "./fixtures/types";

const STORAGE_KEY = "aprendiendo:demo:v1";
const PLAN_SECONDS = 2.5;
const UNIT_SECONDS = 3.5;
const REINFORCEMENT_SECONDS = 5;
const LATENCY_MS = 250;

interface MockReinforcement {
  id: string;
  unitId: string;
  objective: string;
  createdAt: number;
}

interface MockCourse {
  id: string;
  topic: string;
  createdAt: number;
  attempts: Record<string, QuizAttemptResponse>;
  reinforcements: MockReinforcement[];
}

type MockState = Record<string, MockCourse>;

function load(): MockState {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as MockState;
  } catch {
    return {};
  }
}

function save(state: MockState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function fixtureFor(topic: string): FixtureCourse {
  const normalized = topic
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return normalized.includes("puntero") ? punterosEnC : genericCourse(topic);
}

function findCourse(courseId: string): MockCourse {
  const course = load()[courseId];
  if (!course) throw new ApiError("No encontramos ese curso en esta sesión.", 404);
  return course;
}

function parseUnitId(unitId: string) {
  const match = /^(.+)-u(\d+)$/.exec(unitId);
  if (!match) throw new ApiError("No encontramos esa lección.", 404);
  return { courseId: match[1], position: Number(match[2]) };
}

const unitIdFor = (courseId: string, position: number) => `${courseId}-u${position}`;
const elapsedSeconds = (since: number) => (Date.now() - since) / 1000;

function unitWindow(position: number) {
  const start = PLAN_SECONDS + (position - 1) * UNIT_SECONDS;
  return { start, ready: start + UNIT_SECONDS };
}

function unitStatusAt(position: number, elapsed: number): UnitStatus {
  const { start, ready } = unitWindow(position);
  if (elapsed < start) return "queued";
  if (elapsed < ready) return "generating";
  return "ready";
}

function buildEvents(course: MockCourse, fixture: FixtureCourse, elapsed: number): WorkflowEvent[] {
  const lessonCount = fixture.units.length;
  type TimedEvent = Omit<WorkflowEvent, "id" | "createdAt"> & { at: number };
  const timeline: TimedEvent[] = [];
  const push = (at: number, event: Omit<TimedEvent, "at">) => timeline.push({ ...event, at });

  push(0, { agent: "system", step: "plan", message: `Curso en cola: «${course.topic}»` });
  push(0.4, { agent: "designer", step: "plan", message: `Planeando un índice de ${lessonCount} lecciones` });
  push(PLAN_SECONDS, { agent: "system", step: "save", message: "Índice guardado" });

  fixture.units.forEach((unit, index) => {
    const position = index + 1;
    const unitId = unitIdFor(course.id, position);
    const { start, ready } = unitWindow(position);
    push(start, {
      agent: "researcher",
      step: "research",
      unitId,
      message: `Buscando fuentes para la lección ${position}`,
    });
    push(start + 1.2, {
      agent: "designer",
      step: "draft",
      unitId,
      message: `Redactando la lección ${position} con ${unit.sources.length} fuentes`,
    });
    push(start + 2.4, {
      agent: "reviewer",
      step: "review",
      unitId,
      message: `Comprobando las citas de la lección ${position}`,
    });
    push(ready, { agent: "system", step: "save", unitId, message: `Lección ${position} lista` });
  });

  for (const r of course.reinforcements) {
    const at = (r.createdAt - course.createdAt) / 1000;
    push(at, {
      agent: "system",
      step: "grade",
      unitId: r.unitId,
      message: "Quiz calificado: se detectó un objetivo por reforzar",
    });
    push(at + 0.5, {
      agent: "designer",
      step: "reinforce",
      unitId: r.unitId,
      message: `Preparando una práctica sobre: ${r.objective}`,
    });
    push(at + REINFORCEMENT_SECONDS, {
      agent: "reviewer",
      step: "review",
      unitId: r.unitId,
      message: "Práctica de refuerzo revisada",
    });
  }

  return timeline
    .filter((event) => event.at <= elapsed)
    .sort((a, b) => a.at - b.at)
    .map(({ at, ...event }, index) => ({
      ...event,
      id: index + 1,
      createdAt: new Date(course.createdAt + at * 1000).toISOString(),
    }));
}

function reinforcementView(r: MockReinforcement, fixture: FixtureCourse, position: number): Reinforcement {
  const ready = elapsedSeconds(r.createdAt) >= REINFORCEMENT_SECONDS;
  const status: ReinforcementStatus = ready ? "ready" : "generating";
  if (!ready) {
    return {
      id: r.id,
      objective: r.objective,
      status,
      title: null,
      contentMarkdown: null,
      exercise: null,
      error: null,
    };
  }
  const content = fixture.reinforcement(r.objective, fixture.units[position - 1]);
  return {
    id: r.id,
    objective: r.objective,
    status,
    title: content.title,
    contentMarkdown: content.contentMarkdown,
    exercise: content.exercise,
    error: null,
  };
}

export const mockApi = {
  async createCourse(topic: string): Promise<CreateCourseResponse> {
    await sleep(LATENCY_MS);
    const trimmed = topic.trim();
    if (trimmed.length < 2 || trimmed.length > 200) {
      throw new ApiError("El tema debe tener entre 2 y 200 caracteres.", 400);
    }
    const state = load();
    const id = crypto.randomUUID();
    state[id] = { id, topic: trimmed, createdAt: Date.now(), attempts: {}, reinforcements: [] };
    save(state);
    return { courseId: id };
  },

  async getCourse(courseId: string): Promise<CourseResponse> {
    await sleep(LATENCY_MS);
    const course = findCourse(courseId);
    const fixture = fixtureFor(course.topic);
    const elapsed = elapsedSeconds(course.createdAt);
    const planned = elapsed >= PLAN_SECONDS;
    const units = planned
      ? fixture.units.map((unit, index) => ({
          id: unitIdFor(course.id, index + 1),
          position: index + 1,
          title: unit.title,
          objective: unit.objective,
          status: unitStatusAt(index + 1, elapsed),
        }))
      : [];
    const allReady = planned && units.every((unit) => unit.status === "ready");
    const status: CourseStatus = allReady ? "ready" : elapsed < 0.4 ? "queued" : "generating";

    return {
      id: course.id,
      topic: course.topic,
      title: planned ? fixture.title : null,
      summary: planned ? fixture.summary : null,
      level: "beginner",
      lessonCount: fixture.units.length,
      status,
      error: null,
      units,
      events: buildEvents(course, fixture, elapsed),
    };
  },

  async getUnit(unitId: string): Promise<UnitResponse> {
    await sleep(LATENCY_MS);
    const { courseId, position } = parseUnitId(unitId);
    const course = findCourse(courseId);
    const fixture = fixtureFor(course.topic);
    const unit = fixture.units[position - 1];
    const elapsed = elapsedSeconds(course.createdAt);
    if (!unit || elapsed < PLAN_SECONDS) throw new ApiError("Esa lección todavía no existe.", 404);

    const status = unitStatusAt(position, elapsed);
    const ready = status === "ready";
    const sourceId = (ref: string) => `${unitId}-s-${ref}`;
    const reinforcements = course.reinforcements
      .filter((r) => r.unitId === unitId)
      .map((r) => reinforcementView(r, fixture, position));

    const lastAttempt = course.attempts[unitId] ?? null;
    if (lastAttempt?.reinforcement) {
      const current = reinforcements.find((r) => r.id === lastAttempt.reinforcement?.id);
      if (current) lastAttempt.reinforcement.status = current.status;
    }

    return {
      id: unitId,
      courseId,
      position,
      title: unit.title,
      objective: unit.objective,
      status,
      lessonMarkdown: ready ? unit.lessonMarkdown : null,
      exampleMarkdown: ready ? unit.exampleMarkdown : null,
      exercise: ready ? unit.exercise : null,
      error: null,
      sources: ready ? unit.sources.map((s) => ({ ...s, id: sourceId(s.ref) })) : [],
      citations: ready
        ? unit.citations.map((c, i) => ({
            id: `${unitId}-c${i + 1}`,
            sourceId: sourceId(c.sourceRef),
            claim: c.claim,
            excerpt: c.excerpt,
          }))
        : [],
      questions: ready
        ? unit.questions.map((q, i) => {
            const questionId = `${unitId}-q${i + 1}`;
            return {
              id: questionId,
              position: i + 1,
              prompt: q.prompt,
              objective: q.objective,
              options: q.options.map((label, j) => ({ id: `${questionId}-o${j + 1}`, position: j + 1, label })),
            };
          })
        : [],
      reinforcements,
      lastAttempt,
    };
  },

  async submitQuizAttempt(unitId: string, body: QuizAttemptRequest): Promise<QuizAttemptResponse> {
    await sleep(LATENCY_MS * 2);
    const { courseId, position } = parseUnitId(unitId);
    const state = load();
    const course = state[courseId];
    if (!course) throw new ApiError("No encontramos ese curso en esta sesión.", 404);
    const unit = fixtureFor(course.topic).units[position - 1];
    if (!unit) throw new ApiError("No encontramos esa lección.", 404);

    const selections = new Map(body.answers.map((a) => [a.questionId, a.optionId]));
    const results = unit.questions.map((q, i) => {
      const questionId = `${unitId}-q${i + 1}`;
      const selectedOptionId = selections.get(questionId);
      if (!selectedOptionId) throw new ApiError("Responde todas las preguntas antes de enviar.", 400);
      const correctOptionId = `${questionId}-o${q.correct + 1}`;
      return {
        questionId,
        selectedOptionId,
        isCorrect: selectedOptionId === correctOptionId,
        correctOptionId,
        explanation: q.explanation,
        objective: q.objective,
      };
    });

    const failed = results.find((r) => !r.isCorrect);
    let reinforcement: QuizAttemptResponse["reinforcement"] = null;
    if (failed) {
      // Única por alumno, unidad y objetivo: reintentar actualiza la misma práctica.
      let existing = course.reinforcements.find((r) => r.unitId === unitId && r.objective === failed.objective);
      if (existing) {
        existing.createdAt = Date.now();
      } else {
        existing = { id: crypto.randomUUID(), unitId, objective: failed.objective, createdAt: Date.now() };
        course.reinforcements.push(existing);
      }
      reinforcement = { id: existing.id, status: "generating" };
    }

    const response: QuizAttemptResponse = {
      score: { correct: results.filter((r) => r.isCorrect).length, total: results.length },
      results: results.map((r) => ({
        questionId: r.questionId,
        selectedOptionId: r.selectedOptionId,
        isCorrect: r.isCorrect,
        correctOptionId: r.correctOptionId,
        explanation: r.explanation,
      })),
      failedObjective: failed?.objective ?? null,
      reinforcement,
    };
    course.attempts[unitId] = response;
    save(state);
    return response;
  },
};
