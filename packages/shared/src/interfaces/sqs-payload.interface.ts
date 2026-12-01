import { FileType } from '../enums/training.enum.js'

export interface SQSFileProcessingPayload {
  jobId: string
  tenantId: string
  trainingId: string
  s3FileKey: string
  fileType: FileType
  uploadedByUserId: string
}
