import { createQuizAttemptRequestSchema, type CreateQuizAttemptResponse } from "@deskathon/contracts";
import { Hono } from "hono";
import { z } from "zod";
import type { AttemptRepository } from "../../db/repositories/attempts";
import type { EventRepository } from "../../db/repositories/events";
import { isReadable } from "../../db/repositories/units";
import { gradeAttempt } from "../../evaluation/grade";
import { triggerReinforcements, type TriggerDeps } from "../../evaluation/trigger-reinforcement";
import { HttpError } from "../errors";
import type { AuthEnv } from "../middleware/auth";

export interface QuizAttemptRoutesDeps extends TriggerDeps {
  attempts: AttemptRepository;
  events: Pick<EventRepository, "add">;
}

/** Se monta en /api/units. */
export function quizAttemptRoutes({ attempts, events, ...trigger }: QuizAttemptRoutesDeps) {
  return new Hono<AuthEnv>().post("/:unitId/quiz-attempts", async (c) => {
    const userId = c.get("userId");
    const unitId = z.uuid().safeParse(c.req.param("unitId"));
    const unit = unitId.success && (await attempts.findQuiz(unitId.data, userId));
    if (!unit) throw new HttpError("not_found", "No encontramos esa lección.");
    if (!isReadable(unit.status)) {
      throw new HttpError("unit_not_ready", "Esta lección todavía no está lista.");
    }

    const body = createQuizAttemptRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw new HttpError("invalid_request", "Elige una respuesta por pregunta.");
    const { answers } = body.data;
    const questions = new Map(unit.questions.map((question) => [question.id, question]));
    if (!answers.every((answer) => questions.get(answer.questionId)?.optionIds.includes(answer.optionId))) {
      throw new HttpError("invalid_request", "Esas respuestas no corresponden a este quiz. Recarga la página.");
    }

    const answerKey = await attempts.loadAnswerKey(answers.map((answer) => questions.get(answer.questionId)!));
    const { score, results } = gradeAttempt(answers, answerKey);
    const attemptIds = await attempts.save(userId, unit.id, results);
    await events.add({
      courseId: unit.courseId,
      unitId: unit.id,
      agent: "system",
      step: "grade",
      message: `Quiz de la lección ${unit.position} calificado: ${score.correct} de ${score.total}`,
    });

    const reinforcements = await triggerReinforcements({ userId, unit, results, attemptIds }, trigger);
    return c.json<CreateQuizAttemptResponse>({ score, results, reinforcements });
  });
}
