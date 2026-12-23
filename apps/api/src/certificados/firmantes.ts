import { BadRequestException } from '@nestjs/common';
import { limpiarMotivoRechazoIdentidad } from '@apollo/schemas';
import type { FirmaCertificado, Prisma } from '../generated/prisma/client';
import { firmaTieneTrazoVisible } from './imagenes';

export const datosFirmaParaCertificado = { nombre: true, cargo: true, imagen: true } as const;

export function textoFirmanteVisible(texto: string) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(limpiarMotivoRechazoIdentidad(texto));
}

export async function comprobarFirmasConfigurables(
  tx: Prisma.TransactionClient,
  empresaId: string,
  firmaIds: string[],
) {
  if (!firmaIds.length) return;
  const firmas = await tx.firmaCertificado.findMany({
    where: { empresaId, id: { in: firmaIds }, imagen: { not: null } },
    select: datosFirmaParaCertificado,
  });
  if (
    firmas.length !== firmaIds.length ||
    firmas.some(
      ({ nombre, cargo }) => !textoFirmanteVisible(nombre) || !textoFirmanteVisible(cargo),
    )
  ) {
    throw new BadRequestException(
      'Alguna firma no está disponible para esta empresa. Elige firmantes con cargo e imagen.',
    );
  }
  const visibles = await Promise.all(firmas.map(({ imagen }) => firmaTieneTrazoVisible(imagen)));
  if (visibles.includes(false))
    throw new BadRequestException(
      'Alguna firma no tiene un trazo visible. Reemplaza su imagen en Firmas antes de asignarla.',
    );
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
