/**
 * Calcula la nota sobre 20 basada en respuestas correctas (inmutable)
 */
export function calculateEvaluationScore(correctAnswers: number, totalQuestions: number): number {
  if (totalQuestions === 0) return 0;
  const score = (correctAnswers / totalQuestions) * 20;
  return Math.round(score * 100) / 100; // Redondeo a 2 decimales
}

/**
 * Valida si se permite avanzar cápsulas (evita adelantamiento en PWA)
 */
export function validateSequentialAccess(
  completedCapsulesCount: number,
  targetCapsuleIndex: number
): boolean {
  return targetCapsuleIndex <= completedCapsulesCount;
}
