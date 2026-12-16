import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MAX_FIRMAS_CERTIFICADO, z } from '@apollo/schemas';
import type { UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import type { FirmaCertificado } from './emision';
import {
  comprobarFirmasConfigurables,
  datosFirmaParaCertificado,
  firmaParaCertificado,
} from './firmantes';
import { cargarLogoPng, normalizarFirma } from './imagenes';
import { renderCertificadoPdf, type FirmaPlantilla } from './plantilla';
import { urlVerificacion } from './url-verificacion';

/** HU-57 (APO-262): firmantes de la empresa y vista previa de la plantilla. */

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

const firmantesSchema = z
  .object({
    firmaIds: z
      .array(z.string().uuid('Selecciona un firmante del catálogo.'))
      .max(MAX_FIRMAS_CERTIFICADO, `Puedes asignar hasta ${MAX_FIRMAS_CERTIFICADO} firmantes.`),
  })
  .strict();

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
      take: MAX_FIRMAS_CERTIFICADO,
      select: { firmaId: true },
    });
    return { firmaIds: firmantes.map(({ firmaId }) => firmaId), maximo: MAX_FIRMAS_CERTIFICADO };
  }

  /** Reemplaza la lista completa; el orden de la lista es el del certificado. */
  async guardarFirmantes(s: UsuarioSesion, cuerpo: unknown) {
    const entrada = firmantesSchema.safeParse(cuerpo);
    if (!entrada.success)
      throw new BadRequestException(
        entrada.error.issues[0]?.code === 'too_big'
          ? `Puedes asignar hasta ${MAX_FIRMAS_CERTIFICADO} firmantes.`
          : 'Selecciona los firmantes del catálogo.',
      );
    const firmaIds = entrada.data.firmaIds.map((id) => id.toLowerCase());
    if (new Set(firmaIds).size !== firmaIds.length)
      throw new BadRequestException('Selecciona firmantes distintos.');
    const empresaId = this.empresa(s);
    try {
      await this.db.$transaction(async (tx) => {
        const clave = `firmantes-predeterminados:${empresaId}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
        await comprobarFirmasConfigurables(tx, empresaId, firmaIds);
        await tx.firmanteCertificado.deleteMany({ where: { empresaId } });
        if (firmaIds.length) {
          await tx.firmanteCertificado.createMany({
            data: firmaIds.map((firmaId, i) => ({
              empresaId,
              firmaId,
              orden: i + 1,
              actualizadoPorId: s.id,
            })),
          });
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2003', 'P2034'].includes(error.code)
      ) {
        throw new ConflictException(
          'La configuración de firmas cambió. Actualiza la página y vuelve a guardar.',
        );
      }
      throw error;
    }
    return { firmaIds, maximo: MAX_FIRMAS_CERTIFICADO };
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
          take: MAX_FIRMAS_CERTIFICADO,
          select: { firma: { select: datosFirmaParaCertificado } },
        },
      },
    });
    const [logoPng, firmas] = await Promise.all([
      cargarLogoPng(empresa.logoUrl),
      this.firmasConImagen(
        empresaId,
        empresa.firmantesCertificado.flatMap(({ firma }) => firmaParaCertificado(firma)),
      ),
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
