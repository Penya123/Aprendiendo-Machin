/**
 * Tipos de la API: vienen de `@deskathon/contracts` (packages/contracts/), la fuente de verdad.
 * Aquí solo se les da el nombre corto que usan los componentes del frontend.
 */
export type {
  Citation,
  CourseLevel,
  CourseStatus,
  CreateCourseRequest,
  CreateCourseResponse,
  CreateQuizAttemptRequest,
  CreateQuizAttemptResponse,
  Exercise,
  GetCourseResponse as CourseResponse,
  GetUnitResponse as UnitResponse,
  Question,
  QuestionResult,
  QuizResult,
  ReinforcementView as Reinforcement,
  Source,
  UnitStatus,
  UnitSummary,
  WorkflowAgent,
  WorkflowEvent,
  WorkflowStep,
} from "@deskathon/contracts";

import type { UnitStatus } from "@deskathon/contracts";

export type ReinforcementStatus = UnitStatus;
