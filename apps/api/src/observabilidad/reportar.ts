import * as Sentry from '@sentry/nestjs';

/**
 * HT-25: los workers atrapan sus errores para marcar el trabajo como fallido, así que
 * Sentry no los ve solo. Esta función los reporta con el contexto del trabajo.
 */
export function reportarError(error: unknown, contexto: Record<string, string | number>) {
  Sentry.withScope((scope) => {
    for (const [clave, valor] of Object.entries(contexto)) scope.setTag(clave, String(valor));
    Sentry.captureException(error);
  });
}

/**
 * Los workers de materiales usan `new Error('mensaje para el usuario')` para rechazar
 * archivos inválidos: eso es una validación esperada, no un fallo que investigar.
 */
export function esFalloInesperado(e: unknown) {
  return !(e instanceof Error && e.name === 'Error' && !('code' in e));
}
