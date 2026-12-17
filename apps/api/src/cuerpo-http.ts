import type { INestApplication } from '@nestjs/common';
import { json, urlencoded, type ErrorRequestHandler } from 'express';

/**
 * Express rechaza el cuerpo antes de que Nest lo vea, así que sus mensajes no
 * pasan por el filtro de excepciones: salían en inglés y con el detalle técnico
 * (p. ej. «Unexpected end of JSON input»). DEF-87: se responden en español y
 * sin detalles internos.
 */
export const manejarErrorCuerpo: ErrorRequestHandler = (
  error: { type?: string } | null,
  _req,
  res,
  next,
) => {
  if (!error || typeof error !== 'object' || res.headersSent) {
    next(error);
    return;
  }
  if (error.type === 'entity.too.large') {
    res.status(413).json({
      statusCode: 413,
      error: 'Payload Too Large',
      message: 'El tamaño de la solicitud supera el límite de 2 MB.',
    });
    return;
  }
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({
      statusCode: 400,
      error: 'Bad Request',
      message: 'El cuerpo de la solicitud no es un JSON válido.',
    });
    return;
  }
  next(error);
};

export function configurarCuerpoHttp(app: INestApplication) {
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.use(manejarErrorCuerpo);
}
