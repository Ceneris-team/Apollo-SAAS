import type { INestApplication } from '@nestjs/common';
import { json, urlencoded, type ErrorRequestHandler } from 'express';

const manejarCuerpoGrande: ErrorRequestHandler = (error: { type?: string }, _req, res, next) => {
  if (error.type !== 'entity.too.large') {
    next(error);
    return;
  }
  res.status(413).json({
    statusCode: 413,
    message: 'El tamaño de la solicitud supera el límite de 2 MB.',
  });
};

export function configurarCuerpoHttp(app: INestApplication) {
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.use(manejarCuerpoGrande);
}
