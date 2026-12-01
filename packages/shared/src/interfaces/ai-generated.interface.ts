// Estructura JSON que genera el Worker de IA (Claude Haiku 5.5 / Sonnet 5.5)
export interface AICapsuleGenerationOutput {
  title: string;
  sourceReference: {
    slideNumber?: number;
    videoTimestampStart?: number;
    videoTimestampEnd?: number;
  };
  summaryText: string;
  /** HU-26: mismo modelo que el banco manual, para guardarlas con origen IA. */
  questions: Array<{
    id: string;
    type: 'OPCION_UNICA' | 'OPCION_MULTIPLE' | 'VERDADERO_FALSO';
    questionText: string;
    options: Array<{ id: string; text: string }>;
    correctOptionIds: string[];
    explanation: string;
    videoSecond?: number;
  }>;
  scenarios: Array<{
    situation: string;
    options: Array<{ choice: string; consequence: string }>;
  }>;
}
