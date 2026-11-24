export enum TrainingStatus {
  DRAFT = 'DRAFT',               // Queda en borrador tras IA
  IN_REVIEW = 'IN_REVIEW',       // Enviado a revisión por creador
  OBSERVED = 'OBSERVED',         // Devuelto con observaciones por admin
  APPROVED = 'APPROVED',         // Aprobado por administrador
  PUBLISHED = 'PUBLISHED',       // Inmutable y asignado a trabajadores
}

export enum FileType {
  DOCUMENT_PDF = 'DOCUMENT_PDF',
  DOCUMENT_PPT = 'DOCUMENT_PPT',
  VIDEO = 'VIDEO',
}
