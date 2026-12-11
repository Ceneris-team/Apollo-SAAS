import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as Sentry from '@sentry/nestjs';
import type { Params } from 'nestjs-pino';
import { stdTimeFunctions } from 'pino';
import type { UsuarioSesion } from '../auth/decoradores';

/** Cabecera con la que se devuelve (y se acepta) el id de cada petición. */
export const CABECERA_REQUEST_ID = 'X-Request-Id';
const ID_ENTRANTE_VALIDO = /^[A-Za-z0-9._-]{8,64}$/;
/** El health check del ALB y de ECS pega cada 30 s: no aporta nada en los logs. */
const RUTAS_SALUD = new Set(['/api', '/api/']);

type PeticionConUsuario = IncomingMessage & { usuario?: UsuarioSesion };

/** Campos de contexto que acompañan a cada log y a cada error (sin datos personales). */
export function contextoUsuario(usuario: UsuarioSesion | undefined) {
  if (!usuario) return {};
  return {
    usuarioId: usuario.id,
    empresaId: usuario.empresaId ?? 'plataforma',
    rol: usuario.rol,
  };
}

function rutaSinQuery(url: string | undefined) {
  // La query puede llevar términos de búsqueda con nombres de personas: no se guarda.
  return (url ?? '').split('?')[0];
}

/**
 * HT-25 (APO-433): logs estructurados en JSON, una línea por evento, listos para
 * CloudWatch Logs Insights. `LOG_PRETTY=true` los muestra legibles en desarrollo.
 */
export function opcionesLogger(servicio: 'api' | 'worker'): Params {
  const legible = process.env.LOG_PRETTY === 'true';
  return {
    pinoHttp: {
      level: process.env.LOG_LEVEL?.trim() || 'info',
      base: { servicio, entorno: process.env.SENTRY_ENVIRONMENT?.trim() || 'local' },
      timestamp: stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      transport: legible
        ? {
            target: 'pino-pretty',
            options: { singleLine: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
          }
        : undefined,
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const entrante = req.headers['x-request-id'];
        const id =
          typeof entrante === 'string' && ID_ENTRANTE_VALIDO.test(entrante)
            ? entrante
            : randomUUID();
        res.setHeader(CABECERA_REQUEST_ID, id);
        // El mismo id queda en el error de Sentry para cruzarlo con CloudWatch.
        Sentry.getIsolationScope().setTag('request_id', id);
        return id;
      },
      // Se evalúa al terminar la respuesta, cuando el guard ya identificó al usuario.
      customProps: (req: IncomingMessage) => contextoUsuario((req as PeticionConUsuario).usuario),
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: { ignore: (req) => RUTAS_SALUD.has(rutaSinQuery(req.url)) },
      serializers: {
        // Sin cabeceras: ahí viajan las cookies de sesión.
        req: (req: { id?: unknown; method?: string; url?: string }) => ({
          id: req.id,
          method: req.method,
          url: rutaSinQuery(req.url),
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
    },
  };
}
