import type { AnswerKeyEntry, CreateQuizAttemptRequest, QuizResult } from "@deskathon/contracts";

/**
 * Califica en código, sin modelo. Cada respuesta debe tener su entrada en la clave:
 * la ruta ya comprobó que las preguntas y opciones son de la unidad.
 */
export function gradeAttempt(
  answers: CreateQuizAttemptRequest["answers"],
  answerKey: AnswerKeyEntry[],
): QuizResult {
  const keyByQuestion = new Map(answerKey.map((entry) => [entry.questionId, entry]));
  const results = answers.map(({ questionId, optionId }) => {
    const key = keyByQuestion.get(questionId);
    if (!key) throw new Error(`Falta la respuesta correcta de la pregunta ${questionId}`);
    const isCorrect = optionId === key.correctOptionId;
    return {
      questionId,
      selectedOptionId: optionId,
      isCorrect,
      correctOptionId: key.correctOptionId,
      explanation: key.explanation,
      failedObjective: isCorrect ? null : key.objective,
    };
  });
  return {
    score: { correct: results.filter((result) => result.isCorrect).length, total: results.length },
    results,
  };
}
