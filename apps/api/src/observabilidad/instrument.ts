// HT-25: Sentry se inicializa antes que Nest para poder instrumentar http/express.
// Este archivo debe importarse antes que cualquier otro módulo de la app (main.ts y worker.ts).
import * as Sentry from '@sentry/nestjs';

const dsn = process.env.SENTRY_DSN?.trim();

Sentry.init({
  dsn,
  // Sin DSN (desarrollo local, tests) el SDK queda apagado y no envía nada.
  enabled: Boolean(dsn),
  environment: process.env.SENTRY_ENVIRONMENT?.trim() || 'local',
  release: process.env.SENTRY_RELEASE?.trim() || undefined,
  // Solo errores: sin tracing ni profiling (la HU no los pide y consumen cuota).
  // Por defecto el SDK recoge cookies, cabeceras, query y cuerpos (contraseñas del login,
  // datos de trabajadores): aquí solo se permite lo necesario para diagnosticar.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: {
      request: { allow: ['user-agent', 'content-type', 'x-request-id'] },
      response: false,
    },
    httpBodies: [],
    urlQueryParams: false,
    genAI: { inputs: false, outputs: false },
  },
  beforeSend(event) {
    // La sesión viaja en cookies HttpOnly: nunca deben llegar a Sentry.
    if (event.request) {
      delete event.request.cookies;
      if (event.request.headers) {
        delete event.request.headers.cookie;
        delete event.request.headers.authorization;
      }
    }
    return event;
  },
});
