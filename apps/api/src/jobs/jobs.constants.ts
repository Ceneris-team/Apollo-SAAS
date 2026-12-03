export const SQS_CLIENT = Symbol('SQS_CLIENT');
export const SQS_QUEUE_URL = Symbol('SQS_QUEUE_URL');

export const MAX_JOB_RETRIES = 3;
export const MAX_JOB_ATTEMPTS = MAX_JOB_RETRIES + 1;
export const SQS_VISIBILITY_TIMEOUT_SECONDS = 60;
export const MAX_SQS_MESSAGE_BYTES = 1_048_576;
