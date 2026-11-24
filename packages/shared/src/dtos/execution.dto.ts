// Guardado de avance cada 10 segundos
export interface SaveProgressDto {
  trainingId: string;
  capsuleId: string;
  progressSeconds: number;
  completed: boolean;
}

export interface SubmitAnswerDto {
  questionId: string;
  selectedOptionId: string;
}

export interface SubmitEvaluationDto {
  trainingId: string;
  answers: SubmitAnswerDto[];
}

export interface EvaluationResultDto {
  trainingId: string;
  score: number; // 0 a 20
  passed: boolean;
  totalQuestions: number;
  correctAnswers: number;
}
