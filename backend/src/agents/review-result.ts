import { reviewSchema, type Review } from "@deskathon/contracts";

/** Una aprobación contradictoria o con errores locales nunca puede publicar contenido. */
export function reviewResult(output: Review, problems: Review["corrections"] = []): Review {
  const review = reviewSchema.parse(output);
  const corrections = [...review.corrections, ...problems];
  const needsMoreEvidence = review.needsMoreEvidence || problems.length > 0 || !!review.missingEvidence?.trim();
  const approved = review.approved && !needsMoreEvidence && corrections.length === 0;
  if (!approved && corrections.length === 0) {
    corrections.push({ target: "lesson", excerpt: null, issue: "La revisión no aprobó el contenido sin indicar una corrección.",
      suggestion: "Revisar el respaldo de las afirmaciones y detallar los cambios antes de publicar." });
  }
  return reviewSchema.parse({
    approved, needsMoreEvidence,
    missingEvidence: needsMoreEvidence
      ? review.missingEvidence?.trim() || problems.map((problem) => problem.issue).join(" ") || "Falta evidencia para las afirmaciones señaladas."
      : null,
    corrections,
  });
}
