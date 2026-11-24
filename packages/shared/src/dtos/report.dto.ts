export interface ReportFilterDto {
  sedeId?: string;
  areaId?: string;
  puestoId?: string;
  trainingId?: string;
  startDate?: string;
  endDate?: string;
}

export interface AsyncReportJobResponseDto {
  jobId: string;
  status: 'QUEUED' | 'GENERATING' | 'READY';
  downloadUrl?: string; // Enlace temporal para descargas grandes en Excel o PDF
}
