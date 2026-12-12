// Datos de prueba para desarrollar sin API ni agentes. No usar en producción:
// los fragmentos de las fuentes son textos de ejemplo, no citas literales.
import {
  createQuizAttemptRequestSchema,
  createQuizAttemptResponseSchema,
  getCourseResponseSchema,
  getUnitResponseSchema,
  reinforcementViewSchema,
  type GetCourseResponse,
  type GetUnitResponse,
} from "../api";
import { answerKeyEntrySchema, planSchema } from "../schemas";
import answerKeyJson from "./answer-key.json";
import attemptFailedJson from "./attempt-failed.json";
import attemptRequestJson from "./attempt-request.json";
import courseGeneratingJson from "./course-generating.json";
import planJson from "./plan.json";
import reinforcementReadyJson from "./reinforcement-ready.json";
import unitReadyJson from "./unit-ready.json";
export { demoPlan } from "./adaptive-plan";

/** Salida del Diseñador al planear. */
export const planFixture = planSchema.parse(planJson);

/** GET /api/courses/:courseId con la primera lección lista y las demás en proceso. */
export const courseGeneratingFixture = getCourseResponseSchema.parse(courseGeneratingJson);

/** Antes de investigar el temario todavía no se conoce el número de lecciones. */
export const courseQueuedFixture: GetCourseResponse = {
  ...courseGeneratingFixture, status: "queued", title: null, summary: null,
  lessonCount: null, initialLessonCount: null, units: [], events: [],
};

/** GET /api/courses/:courseId con el curso terminado. */
export const courseReadyFixture: GetCourseResponse = {
  ...courseGeneratingFixture,
  status: "ready",
  units: courseGeneratingFixture.units.map((unit) => ({ ...unit, status: "ready" })),
};

/** GET /api/units/:unitId antes de contestar el quiz. */
export const unitReadyFixture = getUnitResponseSchema.parse(unitReadyJson);

/** Cuerpo de POST /api/units/:unitId/quiz-attempts; falla la segunda pregunta. */
export const attemptRequestFixture = createQuizAttemptRequestSchema.parse(attemptRequestJson);

/** Respuestas correctas de unitReadyFixture. Solo para la calificación en el servidor. */
export const answerKeyFixture = answerKeyEntrySchema.array().parse(answerKeyJson);

/** Respuesta a attemptRequestFixture, con la práctica recién encolada. */
export const attemptFailedFixture = createQuizAttemptResponseSchema.parse(attemptFailedJson);

/** La misma práctica cuando ya está lista. */
export const reinforcementReadyFixture = reinforcementViewSchema.parse(reinforcementReadyJson);

/** GET /api/units/:unitId al recargar, con el intento guardado y la práctica lista. */
export const unitReinforcedFixture: GetUnitResponse = {
  ...unitReadyFixture,
  latestResult: { score: attemptFailedFixture.score, results: attemptFailedFixture.results },
  reinforcements: [reinforcementReadyFixture],
};
