import { randomUUID } from 'node:crypto';
import { MAX_FIRMAS_CERTIFICADO, z } from '@apollo/schemas';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import { bloquearDatosIdentidad } from '../auth/vigencia-identidad';
import type { Certificado, Prisma } from '../generated/prisma/client';
import { datosFirmaParaCertificado, firmasParaCertificado } from './firmantes';

/**
 * Formato de las firmas guardadas. Los certificados emitidos antes de HU-56
 * todavía pueden contener tres firmas.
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
 * HU-62: serializa el cierre de cursos y la aprobación de identidad del mismo
 * trabajador para evitar que un certificado quede retenido si ambos ocurren a la vez.
 */
export function bloquearEmisionCertificados(
  tx: Prisma.TransactionClient,
  empresaId: string,
  usuarioId: string,
) {
  const clave = `certificados-identidad:${empresaId}:${usuarioId}`;
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
}

type IdentidadCertificado = Pick<
  Certificado,
  'nombreCompleto' | 'tipoDocumento' | 'numeroDocumento'
>;

/** Devuelve los datos aprobados del envío vigente y los protege de ediciones concurrentes. */
export async function identidadVerificada(
  tx: Prisma.TransactionClient,
  empresaId: string,
  usuarioId: string,
): Promise<IdentidadCertificado | null> {
  await bloquearDatosIdentidad(tx, empresaId, usuarioId);
  const envio = await tx.envioIdentidad.findFirst({
    where: { empresaId, usuarioId, version: versionConsentimiento, estado: 'APROBADA' },
    select: {
      enviadoEn: true,
      versionDatos: true,
      consentimiento: { select: { usuario: { select: { versionDatosIdentidad: true } } } },
    },
  });
  if (
    !envio?.versionDatos ||
    envio.versionDatos !== envio.consentimiento.usuario.versionDatosIdentidad
  )
    return null;
  const verificacion = await tx.verificacionIdentidad.findUnique({
    where: {
      empresaId_usuarioId_version_enviadoEn: {
        empresaId,
        usuarioId,
        version: versionConsentimiento,
        enviadoEn: envio.enviadoEn,
      },
    },
    select: {
      estado: true,
      nombreVerificado: true,
      tipoDocumentoVerificado: true,
      numeroDocumentoVerificado: true,
    },
  });
  if (verificacion?.estado !== 'APROBADA' || !verificacion.nombreVerificado) return null;
  return {
    nombreCompleto: verificacion.nombreVerificado,
    tipoDocumento: verificacion.tipoDocumentoVerificado,
    numeroDocumento: verificacion.numeroDocumentoVerificado,
  };
}

export async function firmasDelCurso(
  tx: Prisma.TransactionClient,
  empresaId: string,
  cursoId: string,
) {
  const firmas = await tx.firmaCapacitacion.findMany({
    where: { capacitacionId: cursoId, empresaId },
    orderBy: { orden: 'asc' },
    take: MAX_FIRMAS_CERTIFICADO,
    select: { firma: { select: datosFirmaParaCertificado } },
  });
  return firmasParaCertificado(firmas);
}

/** Dentro de la aprobación vigente, con el bloqueo del trabajador ya adquirido. */
export async function emitirCertificadosRetenidos(
  tx: Prisma.TransactionClient,
  empresaId: string,
  usuarioId: string,
  identidad: IdentidadCertificado,
) {
  const retenidos = await tx.avanceCapacitacion.findMany({
    where: {
      usuarioId,
      capacitacion: { empresaId },
      OR: [{ aprobadoEn: { not: null } }, { certificadoGanadoEn: { not: null } }],
      certificadoCodigo: null,
    },
    select: {
      id: true,
      capacitacionId: true,
      capacitacion: { select: { titulo: true } },
      aprobadoEn: true,
      mejorNota: true,
      certificadoGanadoEn: true,
      certificadoGanadoNota: true,
    },
  });
  for (const avance of retenidos) {
    const aprobadoEn = avance.certificadoGanadoEn ?? avance.aprobadoEn;
    const nota = avance.certificadoGanadoNota ?? avance.mejorNota;
    if (!aprobadoEn || nota === null) {
      throw new Error('El curso aprobado carece de fecha o nota para emitir el certificado.');
    }
    const certificadoCodigo = await emitirCertificado(tx, {
      usuarioId,
      capacitacionId: avance.capacitacionId,
      capacitacionTitulo: avance.capacitacion.titulo,
      nota,
      aprobadoEn,
      identidad,
      avisarLiberacion: true,
      firmasCurso: await firmasDelCurso(tx, empresaId, avance.capacitacionId),
    });
    await tx.avanceCapacitacion.update({
      where: { id: avance.id },
      data: { certificadoCodigo },
    });
  }
  // HU-77: aprobaciones que vencieron con el certificado todavía retenido.
  const vencidas = await tx.recertificacion.findMany({
    where: { empresaId, usuarioId, certificadoCodigo: null },
    orderBy: { aprobadoEn: 'asc' },
    select: {
      id: true,
      capacitacionId: true,
      aprobadoEn: true,
      nota: true,
      capacitacion: { select: { titulo: true } },
    },
  });
  for (const vencida of vencidas) {
    const certificadoCodigo = await emitirCertificado(tx, {
      usuarioId,
      capacitacionId: vencida.capacitacionId,
      capacitacionTitulo: vencida.capacitacion.titulo,
      nota: vencida.nota,
      aprobadoEn: vencida.aprobadoEn,
      identidad,
      avisarLiberacion: true,
      firmasCurso: await firmasDelCurso(tx, empresaId, vencida.capacitacionId),
    });
    await tx.recertificacion.update({ where: { id: vencida.id }, data: { certificadoCodigo } });
  }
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
    identidad: IdentidadCertificado;
    avisarLiberacion?: boolean;
    firmasCurso?: FirmaCertificado[];
  },
) {
  const usuario = await tx.usuario.findUniqueOrThrow({
    where: { id: entrada.usuarioId },
    select: {
      empresa: {
        select: {
          id: true,
          razonSocial: true,
          logoUrl: true,
          colorPrimario: true,
          colorAcento: true,
          firmantesCertificado: {
            orderBy: { orden: 'asc' },
            take: MAX_FIRMAS_CERTIFICADO,
            select: { firma: { select: datosFirmaParaCertificado } },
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
      ...entrada.identidad,
      capacitacionTitulo: entrada.capacitacionTitulo,
      nota: entrada.nota,
      aprobadoEn: entrada.aprobadoEn,
      empresaRazonSocial: usuario.empresa.razonSocial,
      empresaLogoUrl: usuario.empresa.logoUrl,
      empresaColorPrimario: usuario.empresa.colorPrimario,
      empresaColorAcento: usuario.empresa.colorAcento,
      firmas: entrada.firmasCurso?.length
        ? entrada.firmasCurso
        : await firmasParaCertificado(usuario.empresa.firmantesCertificado),
      plantillaVersion: PLANTILLA_CERTIFICADO_VERSION,
    },
    select: { codigo: true },
  });
  // D3: sin documento el certificado sale con «—» y no se puede corregir después
  // (CA2). Se avisa a los administradores para que lo registren a tiempo para los siguientes.
  if (!entrada.identidad.numeroDocumento) {
    const administradores = await tx.usuario.findMany({
      where: { empresaId: usuario.empresa.id, rol: 'ADMINISTRADOR_EMPRESA', activo: true },
      select: { id: true },
    });
    const nombre = entrada.identidad.nombreCompleto;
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
  if (entrada.avisarLiberacion) {
    await tx.notificacion.create({
      data: {
        empresaId: usuario.empresa.id,
        usuarioId: entrada.usuarioId,
        tipo: 'CERTIFICADO_LIBERADO',
        titulo: 'Tu certificado está disponible',
        mensaje: `Ya puedes consultar el certificado de «${entrada.capacitacionTitulo}» en Mi progreso y constancias.`,
        capacitacionId: entrada.capacitacionId,
      },
    });
  }
  return certificado.codigo;
}
