import type { Prisma } from '../generated/prisma/client';

export function bloquearSesionesUsuario(
  tx: Prisma.TransactionClient,
  usuarioId: string,
) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('sesiones:' || ${usuarioId}, 0))`;
}
