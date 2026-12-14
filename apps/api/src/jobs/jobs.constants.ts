export const SQS_CLIENT = Symbol('SQS_CLIENT');
export const SQS_QUEUE_URL = Symbol('SQS_QUEUE_URL');
/** DEF-57: cola de errores (DLQ) que el worker concilia con trabajos_async. */
export const SQS_DLQ_URL = Symbol('SQS_DLQ_URL');

export const MAX_JOB_RETRIES = 3;
export const MAX_JOB_ATTEMPTS = MAX_JOB_RETRIES + 1;
export const SQS_VISIBILITY_TIMEOUT_SECONDS = 60;
export const MAX_SQS_MESSAGE_BYTES = 1_048_576;

/**
 * DEF-57: un mensaje de la DLQ ya conciliado se oculta 12 h (el máximo de SQS)
 * para no releerlo a cada rato; sigue en la DLQ para soporte durante 14 días.
 */
export const DLQ_VISIBILITY_TIMEOUT_SECONDS = 43_200;
/** DEF-57: cada cuánto se cierran los trabajos cuyo worker se cayó en el último intento. */
export const STALE_JOBS_SWEEP_MS = 60_000;
/** DEF-57: tipo con el que se registra un mensaje de la DLQ que no es un trabajo válido. */
export const TIPO_MENSAJE_INVALIDO = 'MENSAJE_INVALIDO';
/** Cuánto del cuerpo de un mensaje inválido se guarda para soporte. */
export const MAX_CUERPO_INVALIDO = 10_000;
