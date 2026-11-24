export interface CertificatePublicVerifyDto {
  certificateCode: string;
}

export interface CertificatePublicResponseDto {
  isValid: boolean;
  workerFullName: string;
  trainingTitle: string;
  issueDate: string;
  score: number;
  companyName: string;
  qrCodeUrl: string;
}
