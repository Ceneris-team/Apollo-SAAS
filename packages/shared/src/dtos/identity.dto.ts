import { VerificationStatus } from '../enums/processing.enum';

export interface VerifyIdentitySelfieDto {
  workerId: string;
  trainingId: string;
  selfieS3Key: string;
}

export interface IdentityVerificationResultDto {
  status: VerificationStatus;
  confidenceScore: number;
  attemptsCount: number; // Tras 3 fallos pasa a revisión manual
  requiresManualReview: boolean;
}
