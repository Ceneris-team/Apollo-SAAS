export const S3_CLIENT = Symbol('S3_CLIENT');

// Keep these limits aligned with packages/shared/src/dtos/upload.dto.ts.
export const MAX_UPLOAD_BYTES = 10 * 1024 ** 3;
export const S3_PART_SIZE_BYTES = 64 * 1024 ** 2;
export const S3_MAX_PARTS = 10_000;
export const S3_PRESIGNED_URL_TTL_SECONDS = 300;
export const S3_UPLOAD_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
