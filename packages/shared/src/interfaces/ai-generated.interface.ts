// Estructura JSON que genera el Worker de IA (Claude Haiku 5.5 / Sonnet 5.5)
export interface AICapsuleGenerationOutput {
  title: string;
  sourceReference: {
    slideNumber?: number;
    videoTimestampStart?: number;
    videoTimestampEnd?: number;
  };
  summaryText: string;
  questions: Array<{
    id: string;
    questionText: string;
    options: Array<{ id: string; text: string }>;
    correctOptionId: string;
  }>;
  scenarios: Array<{
    situation: string;
    options: Array<{ choice: string; consequence: string }>;
  }>;
}
