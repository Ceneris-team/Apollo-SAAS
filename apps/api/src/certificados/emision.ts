import { randomUUID } from 'node:crypto';
import { z } from '@apollo/schemas';
import type { Prisma } from '../generated/prisma/client';

/** Firmas que se imprimen en el certificado (CA3). Se copian al emitir. */
export const firmasCertificado = z
  .array(
    z.object({
      nombre: z.string().min(1),
      cargo: z.string().min(1).optional(),
      imagenUrl: z
        .string()
        .url()
        .refine((url) => /^https?:\/\//i.test(url))
        .optional(),
    }),
  )
  .max(3);

export type FirmaCertificado = z.infer<typeof firmasCertificado>[number];

/** Versión de la plantilla con la que se emite; el PDF se arma con esa versión. */
export const PLANTILLA_CERTIFICADO_VERSION = 1;

/**
 * HU-57: emite el certificado del trabajador para una capacitación aprobada.
 * Copia los datos del momento (nombre, documento, curso, nota, empresa) en
 * `certificados`, que la BD no deja modificar ni borrar (APO-263). Debe
 * llamarse dentro de la transacción que registra la aprobación.
 */
export async function emitirCertificado(
  tx: Prisma.TransactionClient,
  entrada: {
    usuarioId: string;
    capacitacionId: string;
    capacitacionTitulo: string;
    nota: number;
    aprobadoEn: Date;
  },
) {
  const usuario = await tx.usuario.findUniqueOrThrow({
    where: { id: entrada.usuarioId },
    select: {
      nombres: true,
      apellidos: true,
      tipoDocumento: true,
      numeroDocumento: true,
      empresa: { select: { id: true, razonSocial: true, logoUrl: true } },
    },
  });
  if (!usuario.empresa)
    throw new Error('Solo se emiten certificados a trabajadores de una empresa.');
  const certificado = await tx.certificado.create({
    data: {
      codigo: randomUUID(),
      empresaId: usuario.empresa.id,
      usuarioId: entrada.usuarioId,
      capacitacionId: entrada.capacitacionId,
      nombreCompleto: `${usuario.nombres} ${usuario.apellidos}`.trim(),
      tipoDocumento: usuario.tipoDocumento,
      numeroDocumento: usuario.numeroDocumento,
      capacitacionTitulo: entrada.capacitacionTitulo,
      nota: entrada.nota,
      aprobadoEn: entrada.aprobadoEn,
      empresaRazonSocial: usuario.empresa.razonSocial,
      empresaLogoUrl: usuario.empresa.logoUrl,
      firmas: [],
      plantillaVersion: PLANTILLA_CERTIFICADO_VERSION,
    },
    select: { codigo: true },
  });
  return certificado.codigo;
}
