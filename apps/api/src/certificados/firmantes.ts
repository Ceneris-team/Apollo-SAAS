import { BadRequestException } from '@nestjs/common';
import type { FirmaCertificado, Prisma } from '../generated/prisma/client';

export const datosFirmaParaCertificado = { nombre: true, cargo: true, imagen: true } as const;

export async function comprobarFirmasConfigurables(
  tx: Prisma.TransactionClient,
  empresaId: string,
  firmaIds: string[],
) {
  if (!firmaIds.length) return;
  const firmas = await tx.firmaCertificado.findMany({
    where: { empresaId, id: { in: firmaIds }, imagen: { not: null } },
    select: { cargo: true },
  });
  if (firmas.length !== firmaIds.length || firmas.some(({ cargo }) => !cargo.trim())) {
    throw new BadRequestException(
      'Alguna firma no está disponible para esta empresa. Elige firmantes con cargo e imagen.',
    );
  }
}

export function firmaParaCertificado(firma: Pick<FirmaCertificado, 'nombre' | 'cargo' | 'imagen'>) {
  if (!firma.cargo.trim() || !firma.imagen?.length) return [];
  return [
    {
      nombre: firma.nombre,
      cargo: firma.cargo,
      imagenUrl: `data:image/png;base64,${Buffer.from(firma.imagen).toString('base64')}`,
    },
  ];
}
