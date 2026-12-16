import type { Prisma } from '../generated/prisma/client';

export async function bloquearDatosIdentidad(
  tx: Prisma.TransactionClient,
  empresaId: string,
  usuarioId: string,
) {
  await tx.$executeRaw`
    SELECT 1 FROM "usuarios"
    WHERE "id" = ${usuarioId}::UUID AND "empresa_id" = ${empresaId}::UUID
    FOR SHARE
  `;
}

export function requiereNuevoEnvio(
  envio: { estado: string; versionDatos: string | null },
  versionActual: string,
) {
  return envio.estado !== 'RECHAZADA' && envio.versionDatos !== versionActual;
}
