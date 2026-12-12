"use client";

/**
 * API simulada para el modo demo (sin NEXT_PUBLIC_API_URL).
 *
 * Imita el contrato de @deskathon/contracts: la generación avanza con el tiempo (índice → lección 1 → 2 → 3),
 * el quiz se califica y, ante un error, aparece una práctica de refuerzo. El estado se guarda en
 * localStorage para que recargar conserve el curso y el intento, como en el recorrido de entrega.
 */

import { ApiError } from "./api-error";
import { createCourseRequestSchema } from "@deskathon/contracts";
import type { Plan } from "@deskathon/contracts";
import { demoPlan } from "@deskathon/contracts/fixtures";
import type {
  CourseResponse,
  CourseLevel,
  CourseStatus,
  CreateCourseResponse,
  CreateQuizAttemptRequest,
  CreateQuizAttemptResponse,
  QuestionResult,
  QuizResult,
  Reinforcement,
  ReinforcementStatus,
  UnitResponse,
  UnitStatus,
  WorkflowEvent,
} from "./contracts";
import { genericCourse } from "./fixtures/generic";
import { punterosEnC } from "./fixtures/punteros-en-c";
import type { FixtureCourse } from "./fixtures/types";

const STORAGE_KEY = "aprendiendo:demo:v2";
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
  /** Ausente en cursos guardados antes de incorporar el selector. */
  level?: CourseLevel;
  /** Solo los cursos nuevos guardan un índice; los anteriores usan el fixture legado. */
  outline?: Plan;
  fixtureKey?: "pointers-v1" | "generic-v1";
  createdAt: number;
  /** Última respuesta a cada pregunta, por unidad (equivale a latestResult). */
  answers: Record<string, Record<string, QuestionResult>>;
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

function legacyFixture(topic: string, level: CourseLevel = "beginner"): FixtureCourse {
  const normalized = topic
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return normalized.includes("puntero") && level === "beginner" ? punterosEnC : genericCourse(topic, level);
}

function fixtureFor(course: MockCourse): FixtureCourse {
  if (!course.outline) return legacyFixture(course.topic, course.level);
  if (course.fixtureKey === "pointers-v1") return punterosEnC;
  return genericCourse(course.topic, course.level, course.outline);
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
  type TimedEvent = Omit<WorkflowEvent, "id" | "createdAt"> & { at: number };
  const timeline: TimedEvent[] = [];
  const push = (at: number, event: Omit<TimedEvent, "at" | "unitId"> & { unitId?: string }) =>
    timeline.push({ unitId: null, ...event, at });

  push(0, { agent: "system", step: "plan", message: `Curso en cola: «${course.topic}»` });
  push(0.2, { agent: "researcher", step: "research", message: "Buscando temarios, conceptos y prerrequisitos" });
  push(0.6, { agent: "designer", step: "plan", message: "Planeando el índice según el tema y el nivel" });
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
  };
}

function toQuizResult(answers: Record<string, QuestionResult> | undefined): QuizResult | null {
  const results = Object.values(answers ?? {});
  if (results.length === 0) return null;
  return { score: { correct: results.filter((x) => x.isCorrect).length, total: results.length }, results };
}

export const mockApi = {
  async createCourse(topic: string, level: CourseLevel = "beginner"): Promise<CreateCourseResponse> {
    await sleep(LATENCY_MS);
    const parsed = createCourseRequestSchema.safeParse({ topic, level });
    if (!parsed.success) {
      throw new ApiError("Escribe un tema de entre 2 y 200 caracteres y un nivel válido.", 400);
    }
    const state = load();
    const id = crypto.randomUUID();
    const fixture = legacyFixture(parsed.data.topic, parsed.data.level);
    const pointers = fixture === punterosEnC;
    const outline = pointers ? {
      title: fixture.title, summary: fixture.summary,
      units: fixture.units.map(({ title, objective }) => ({ title, objective })),
    } : demoPlan(parsed.data.topic, parsed.data.level);
    state[id] = { id, ...parsed.data, outline, fixtureKey: pointers ? "pointers-v1" : "generic-v1",
      createdAt: Date.now(), answers: {}, reinforcements: [] };
    save(state);
    return { courseId: id };
  },

  async getCourse(courseId: string): Promise<CourseResponse> {
    await sleep(LATENCY_MS);
    const course = findCourse(courseId);
    const fixture = fixtureFor(course);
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
      level: course.level ?? "beginner",
      lessonCount: planned ? fixture.units.length : null,
      initialLessonCount: planned ? fixture.units.length : null,
      status,
      error: null,
      units,
      events: buildEvents(course, fixture, elapsed),
      createdAt: new Date(course.createdAt).toISOString(),
    };
  },

  async getUnit(unitId: string): Promise<UnitResponse> {
    await sleep(LATENCY_MS);
    const { courseId, position } = parseUnitId(unitId);
    const course = findCourse(courseId);
    const fixture = fixtureFor(course);
    const unit = fixture.units[position - 1];
    const elapsed = elapsedSeconds(course.createdAt);
    if (!unit || elapsed < PLAN_SECONDS) throw new ApiError("Esa lección todavía no existe.", 404);

    const status = unitStatusAt(position, elapsed);
    const ready = status === "ready";
    const sourceId = (ref: string) => `${unitId}-s-${ref}`;
    const reinforcements = course.reinforcements
      .filter((r) => r.unitId === unitId)
      .map((r) => reinforcementView(r, fixture, position));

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
      latestResult: toQuizResult(course.answers[unitId]),
      reinforcements,
    };
  },

  async submitQuizAttempt(unitId: string, body: CreateQuizAttemptRequest): Promise<CreateQuizAttemptResponse> {
    await sleep(LATENCY_MS * 2);
    const { courseId, position } = parseUnitId(unitId);
    const state = load();
    const course = state[courseId];
    if (!course) throw new ApiError("No encontramos ese curso en esta sesión.", 404);
    const fixture = fixtureFor(course);
    const unit = fixture.units[position - 1];
    if (!unit) throw new ApiError("No encontramos esa lección.", 404);
    if (body.answers.length === 0) throw new ApiError("Responde al menos una pregunta.", 400);

    // Se puede contestar todo el quiz o solo algunas preguntas.
    const questions = new Map(unit.questions.map((q, i) => [`${unitId}-q${i + 1}`, q]));
    const results: QuestionResult[] = body.answers.map(({ questionId, optionId }) => {
      const question = questions.get(questionId);
      if (!question) throw new ApiError("Esa pregunta no pertenece a la lección.", 400);
      const correctOptionId = `${questionId}-o${question.correct + 1}`;
      const isCorrect = optionId === correctOptionId;
      return {
        questionId,
        selectedOptionId: optionId,
        isCorrect,
        correctOptionId,
        explanation: question.explanation,
        failedObjective: isCorrect ? null : question.objective,
      };
    });

    // Una práctica por objetivo fallado: reintentar actualiza la misma.
    const failedObjectives = [...new Set(results.flatMap((x) => (x.failedObjective ? [x.failedObjective] : [])))];
    const touched = failedObjectives.map((objective) => {
      let existing = course.reinforcements.find((x) => x.unitId === unitId && x.objective === objective);
      if (existing) {
        existing.createdAt = Date.now();
      } else {
        existing = { id: crypto.randomUUID(), unitId, objective, createdAt: Date.now() };
        course.reinforcements.push(existing);
      }
      return existing;
    });

    course.answers[unitId] = {
      ...course.answers[unitId],
      ...Object.fromEntries(results.map((x) => [x.questionId, x])),
    };
    save(state);

    return {
      score: { correct: results.filter((x) => x.isCorrect).length, total: results.length },
      results,
      reinforcements: touched.map((x) => reinforcementView(x, fixture, position)),
    };
  },
};
