import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from '@apollo/schemas';
import type { UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import type { FirmaCertificado } from './emision';
import { cargarLogoPng, normalizarFirma } from './imagenes';
import { renderCertificadoPdf, type FirmaPlantilla } from './plantilla';

/** HU-57 (APO-262): firmantes de la empresa y vista previa de la plantilla. */

export const MSJ_FIRMA_NO_ENCONTRADA =
  'La imagen de una firma ya no está disponible. Súbela otra vez.';

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const firmantesSchema = z
  .array(
    z
      .object({
        nombre: z.string().trim().min(3, 'Escribe el nombre de quien firma.').max(120),
        cargo: z
          .string()
          .trim()
          .max(120)
          .transform((cargo) => cargo || null)
          .nullish(),
        imagenSha256: sha256.nullish(),
      })
      .strict(),
  )
  .max(3, 'Puedes registrar hasta 3 firmantes.');

export type FirmanteEntrada = z.infer<typeof firmantesSchema>[number];

/** URL pública para verificar un certificado (va en el QR). */
export function urlVerificacion(codigo: string) {
  const base =
    process.env.CERTIFICADOS_URL_BASE ||
    (process.env.CLOUDFRONT_DOMAIN
      ? `https://${process.env.CLOUDFRONT_DOMAIN}`
      : 'http://localhost:5173');
  return `${base.replace(/\/+$/, '')}/certificados/${codigo}`;
}

/** Datos de ejemplo de la vista previa: nunca de un trabajador real. */
const CODIGO_EJEMPLO = '00000000-0000-4000-8000-000000000000';

@Injectable()
export class ConfiguracionCertificadoService {
  constructor(private readonly db: PrismaService) {}

  private empresa(s: UsuarioSesion) {
    if (!s.empresaId) throw new BadRequestException('La sesión no pertenece a una empresa.');
    return s.empresaId;
  }

  async firmantes(s: UsuarioSesion) {
    const firmantes = await this.db.firmanteCertificado.findMany({
      where: { empresaId: this.empresa(s) },
      orderBy: { orden: 'asc' },
      select: { orden: true, nombre: true, cargo: true, imagenSha256: true, actualizadoEn: true },
    });
    return { firmantes, maximo: 3 };
  }

  /** Reemplaza la lista completa; el orden de la lista es el del certificado. */
  async guardarFirmantes(s: UsuarioSesion, cuerpo: unknown) {
    const entrada = firmantesSchema.safeParse(
      cuerpo && typeof cuerpo === 'object' ? (cuerpo as { firmantes?: unknown }).firmantes : cuerpo,
    );
    if (!entrada.success)
      throw new BadRequestException(entrada.error.issues[0]?.message ?? 'Firmantes no válidos.');
    const empresaId = this.empresa(s);
    await this.db.$transaction(async (tx) => {
      const hashes = [
        ...new Set(
          entrada.data.flatMap(({ imagenSha256 }) => (imagenSha256 ? [imagenSha256] : [])),
        ),
      ];
      if (hashes.length) {
        const existentes = await tx.imagenFirma.count({
          where: { empresaId, sha256: { in: hashes } },
        });
        if (existentes !== hashes.length) throw new BadRequestException(MSJ_FIRMA_NO_ENCONTRADA);
      }
      await tx.firmanteCertificado.deleteMany({ where: { empresaId } });
      if (entrada.data.length)
        await tx.firmanteCertificado.createMany({
          data: entrada.data.map((firmante, i) => ({
            empresaId,
            orden: i + 1,
            nombre: firmante.nombre,
            cargo: firmante.cargo ?? null,
            imagenSha256: firmante.imagenSha256 ?? null,
            actualizadoPorId: s.id,
          })),
        });
    });
    return this.firmantes(s);
  }

  async subirImagen(s: UsuarioSesion, archivo: Express.Multer.File | undefined) {
    if (!archivo) throw new BadRequestException('Adjunta la imagen de la firma.');
    const empresaId = this.empresa(s);
    const imagen = await normalizarFirma(archivo.buffer);
    // Solo inserción: si ya existe la misma imagen, se reutiliza.
    await this.db.imagenFirma.createMany({
      data: [{ empresaId, ...imagen, png: new Uint8Array(imagen.png) }],
      skipDuplicates: true,
    });
    return { sha256: imagen.sha256, ancho: imagen.ancho, alto: imagen.alto };
  }

  async imagen(s: UsuarioSesion, sha: string) {
    if (!sha256.safeParse(sha).success) throw new NotFoundException('Imagen no encontrada');
    const imagen = await this.db.imagenFirma.findUnique({
      where: { empresaId_sha256: { empresaId: this.empresa(s), sha256: sha } },
      select: { png: true },
    });
    if (!imagen) throw new NotFoundException('Imagen no encontrada');
    return Buffer.from(imagen.png);
  }

  /** Imágenes de las firmas de una empresa, por hash, para armar el PDF. */
  async firmasConImagen(
    empresaId: string,
    firmas: readonly FirmaCertificado[],
  ): Promise<FirmaPlantilla[]> {
    const hashes = firmas.flatMap(({ imagenSha256 }) => (imagenSha256 ? [imagenSha256] : []));
    const imagenes = hashes.length
      ? await this.db.imagenFirma.findMany({
          where: { empresaId, sha256: { in: hashes } },
          select: { sha256: true, png: true },
        })
      : [];
    const porHash = new Map(imagenes.map(({ sha256, png }) => [sha256, new Uint8Array(png)]));
    return firmas.map(({ nombre, cargo, imagenSha256, imagenUrl }) => ({
      nombre,
      cargo: cargo ?? null,
      imagenPng: imagenUrl
        ? Buffer.from(imagenUrl.slice('data:image/png;base64,'.length), 'base64')
        : imagenSha256
          ? (porHash.get(imagenSha256) ?? null)
          : null,
    }));
  }

  /**
   * PDF con la plantilla actual de la empresa (logo, colores y firmantes) y
   * datos de ejemplo, con marca de agua. Sirve para revisar antes de emitir.
   */
  async vistaPrevia(s: UsuarioSesion) {
    const empresaId = this.empresa(s);
    const empresa = await this.db.empresa.findUniqueOrThrow({
      where: { id: empresaId },
      select: {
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
    });
    const [logoPng, firmas] = await Promise.all([
      cargarLogoPng(empresa.logoUrl),
      this.firmasConImagen(empresaId, empresa.firmantesCertificado),
    ]);
    return renderCertificadoPdf({
      codigo: CODIGO_EJEMPLO,
      urlVerificacion: urlVerificacion(CODIGO_EJEMPLO),
      nombreCompleto: 'Nombre Apellido Apellido',
      tipoDocumento: 'DNI',
      numeroDocumento: '00000000',
      capacitacionTitulo: 'Nombre de la capacitación de ejemplo',
      nota: 18,
      aprobadoEn: new Date(),
      empresaRazonSocial: empresa.razonSocial,
      logoPng,
      colorPrimario: empresa.colorPrimario,
      colorAcento: empresa.colorAcento,
      firmas,
      vistaPrevia: true,
    });
  }
}
