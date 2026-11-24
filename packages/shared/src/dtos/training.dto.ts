import { FileType, TrainingStatus } from '../enums/training.enum';

// Subida directa a S3 con URL prefirmada
export interface RequestPresignedUrlDto {
  fileName: string;
  fileType: FileType;
  fileSizeBytes: number;
}

export interface PresignedUrlResponseDto {
  uploadUrl: string;
  fileKey: string;
}

// Actualización / Edición por el Creador (Fase 7 del Flujo)
export interface UpdateTrainingContentDto {
  trainingId: string;
  title: string;
  description?: string;
  capsules: Array<{
    id: string;
    title: string;
    contentJson: Record<string, any>;
    imageUrl?: string;
  }>;
}

// Revisión / Aprobación por el Admin (Fase 8 del Flujo)
export interface ReviewTrainingDto {
  trainingId: string;
  approved: boolean;
  observations?: string;
}
