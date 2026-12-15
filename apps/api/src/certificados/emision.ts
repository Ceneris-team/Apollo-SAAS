import { randomUUID } from 'node:crypto';
import { z } from '@apollo/schemas';
import type { Prisma } from '../generated/prisma/client';

/**
 * Firmas que se imprimen en el certificado (CA3). Se copian de los firmantes
 * de la empresa al emitir; la imagen va por su hash (imagenes_firma no cambia).
 */
export const firmasCertificado = z
  .array(
    z.object({
      nombre: z.string().min(1),
      cargo: z.string().min(1).nullish(),
      imagenUrl: z
        .string()
        .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/)
        .optional(),
      imagenSha256: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .nullish(),
    }),
  )
  .max(3);

export type FirmaCertificado = z.infer<typeof firmasCertificado>[number];

/** Versión de la plantilla con la que se emite; el PDF se arma con esa versión. */
export const PLANTILLA_CERTIFICADO_VERSION = 1;

/**
 * HU-57 (D1): CA1 exige identidad verificada antes de emitir. La verificación
 * por selfie es otra HU y aún no existe, así que por ahora siempre aprueba.
 * Cuando exista, esta función consultará su resultado y `finalizar()` dejará de
 * emitir mientras no esté verificada.
 */
export function identidadVerificada(
  tx: Prisma.TransactionClient,
  usuarioId: string,
): Promise<boolean> {
  void tx;
  void usuarioId;
  return Promise.resolve(true);
}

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
    firmasCurso?: FirmaCertificado[];
  },
) {
  const usuario = await tx.usuario.findUniqueOrThrow({
    where: { id: entrada.usuarioId },
    select: {
      nombres: true,
      apellidos: true,
      tipoDocumento: true,
      numeroDocumento: true,
      empresa: {
        select: {
          id: true,
          razonSocial: true,
          logoUrl: true,
          colorPrimario: true,
          colorAcento: true,
          firmantesCertificado: {
            orderBy: { orden: 'asc' },
            take: 3,
            select: { nombre: true, cargo: true, imagenSha256: true },
          },
        },
      },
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
      empresaColorPrimario: usuario.empresa.colorPrimario,
      empresaColorAcento: usuario.empresa.colorAcento,
      firmas: entrada.firmasCurso?.length
        ? entrada.firmasCurso
        : usuario.empresa.firmantesCertificado.map(({ nombre, cargo, imagenSha256 }) => ({
            nombre,
            cargo,
            imagenSha256,
          })),
      plantillaVersion: PLANTILLA_CERTIFICADO_VERSION,
    },
    select: { codigo: true },
  });
  // D3: sin documento el certificado sale con «—» y no se puede corregir después
  // (CA2). Se avisa a los administradores para que lo registren a tiempo para los siguientes.
  if (!usuario.numeroDocumento) {
    const administradores = await tx.usuario.findMany({
      where: { empresaId: usuario.empresa.id, rol: 'ADMINISTRADOR_EMPRESA', activo: true },
      select: { id: true },
    });
    const nombre = `${usuario.nombres} ${usuario.apellidos}`.trim();
    if (administradores.length)
      await tx.notificacion.createMany({
        data: administradores.map(({ id }) => ({
          empresaId: usuario.empresa!.id,
          usuarioId: id,
          tipo: 'CERTIFICADO_SIN_DOCUMENTO' as const,
          titulo: 'Certificado emitido sin documento',
          mensaje:
            `${nombre} aprobó «${entrada.capacitacionTitulo}» y su certificado salió sin DNI. Registra su documento para los próximos certificados.`.slice(
              0,
              500,
            ),
        })),
      });
  }
  return certificado.codigo;
}
