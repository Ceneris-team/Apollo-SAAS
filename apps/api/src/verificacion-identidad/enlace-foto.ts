import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { JWT_TEST_SECRET } from '../auth/jwt.constants';

const TTL_SEGUNDOS = 60;

function firma(referencia: readonly string[], vence: number) {
  const secreto =
    process.env.JWT_ACCESS_SECRET ||
    (process.env.NODE_ENV === 'test' ? JWT_TEST_SECRET : undefined);
  if (!secreto || Buffer.byteLength(secreto) < 32) {
    throw new ServiceUnavailableException('Los enlaces de identidad no están disponibles.');
  }
  return createHmac('sha256', secreto)
    .update(JSON.stringify(['ht24-foto-identidad', ...referencia, vence]))
    .digest();
}

export function firmarFoto(referencia: readonly string[]) {
  const vence = Math.floor(Date.now() / 1000) + TTL_SEGUNDOS;
  return `${vence}.${firma(referencia, vence).toString('base64url')}`;
}

export function comprobarEnlaceFoto(referencia: readonly string[], token: string) {
  const [expiracion, codigo] = token.split('.');
  const vence = Number(expiracion);
  if (
    !/^\d{1,12}\.[A-Za-z0-9_-]{43}$/.test(token) ||
    vence <= Math.floor(Date.now() / 1000) ||
    !timingSafeEqual(firma(referencia, vence), Buffer.from(codigo, 'base64url'))
  ) {
    throw new ForbiddenException('El enlace de la foto venció o no es válido.');
  }
}
