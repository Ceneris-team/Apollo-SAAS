import { getSignedCookies } from '@aws-sdk/cloudfront-signer';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { AlmacenMaterial } from '../materiales/almacen';
import { ventanaFirma } from '../materiales/render';
import {
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { exigirCapsulaDesbloqueada } from '../mis-capacitaciones/orden-capsulas';

/**
 * HT-12: acceso autorizado a la playlist HLS. Las cookies firmadas de CloudFront
 * cubren el manifiesto, sus variantes, los segmentos y la miniatura.
 */
@Injectable()
export class VideoCapsulaService {
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  private async filtro(s: UsuarioSesion, cursoId: string) {
    if (s.rol !== 'TRABAJADOR') return filtroCapacitacion(s, cursoId);
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    return filtroCapacitacionTrabajador(s, cursoId, puestos);
  }

  async obtener(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const curso = await this.db.capacitacion.findFirst({
      where: await this.filtro(s, cursoId),
      select: { id: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const capsula = await this.db.capsula.findFirst({
      where: { id: capsulaId, capacitacionId: cursoId },
      include: {
        material: {
          select: {
            estado: true,
            extension: true,
            claveS3: true,
            videoEstado: true,
            videoMotivo: true,
            videoManifestKey: true,
            videoThumbnailKey: true,
          },
        },
      },
    });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    await exigirCapsulaDesbloqueada(this.db, s, cursoId, capsulaId);
    if (capsula.tipo !== 'VIDEO' || !capsula.material)
      throw new BadRequestException('Esta cápsula no es de video.');
    if (capsula.material.estado !== 'LISTO')
      throw new BadRequestException('El video todavía no está listo.');
    const { inicioSeg, finSeg } = capsula.contenido as {
      inicioSeg: number;
      finSeg: number;
    };
    if (capsula.material.videoEstado === 'NO_APLICA') {
      const { firmadoEn, segundos, expiraEn } = ventanaFirma();
      return {
        capsula: { id: capsula.id, titulo: capsula.titulo },
        estado: 'LISTO' as const,
        motivo: null,
        url: await this.almacen.firmarLectura(capsula.material.claveS3, firmadoEn, segundos),
        thumbnailUrl: null,
        tipo:
          capsula.material.extension === 'mov'
            ? ('video/quicktime' as const)
            : ('video/mp4' as const),
        inicioSeg,
        finSeg,
        expiraEn: expiraEn.toISOString(),
      };
    }
    if (capsula.material.videoEstado === 'ERROR')
      return {
        capsula: { id: capsula.id, titulo: capsula.titulo },
        estado: 'ERROR' as const,
        motivo: capsula.material.videoMotivo,
        url: null,
        thumbnailUrl: null,
        tipo: 'application/vnd.apple.mpegurl' as const,
        inicioSeg,
        finSeg,
        expiraEn: null,
      };
    const domain = process.env.CLOUDFRONT_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const keyPairId = process.env.CLOUDFRONT_MEDIA_KEY_PAIR_ID;
    const privateKey = process.env.CLOUDFRONT_MEDIA_PRIVATE_KEY;
    if (!domain || !keyPairId || !privateKey)
      throw new ServiceUnavailableException('La entrega segura de video no está configurada.');
    if (
      capsula.material.videoEstado !== 'LISTO' ||
      !capsula.material.videoManifestKey ||
      !capsula.material.videoThumbnailKey
    )
      return {
        capsula: { id: capsula.id, titulo: capsula.titulo },
        estado: 'PROCESANDO' as const,
        motivo: null,
        url: null,
        thumbnailUrl: null,
        tipo: 'application/vnd.apple.mpegurl' as const,
        inicioSeg,
        finSeg,
        expiraEn: null,
      };

    const { videoManifestKey, videoThumbnailKey } = capsula.material;
    const prefijo = videoManifestKey.slice(0, videoManifestKey.lastIndexOf('/') + 1);
    const expiraEn = new Date(Date.now() + 60 * 60_000);
    const policy = JSON.stringify({
      Statement: [
        {
          Resource: `https://${domain}/media/${prefijo.slice('media/'.length)}*`,
          Condition: { DateLessThan: { 'AWS:EpochTime': Math.floor(expiraEn.getTime() / 1000) } },
        },
      ],
    });
    const cookies = getSignedCookies({ keyPairId, privateKey, policy });
    return {
      capsula: { id: capsula.id, titulo: capsula.titulo },
      estado: 'LISTO' as const,
      motivo: null,
      url: `https://${domain}/${videoManifestKey}`,
      thumbnailUrl: `https://${domain}/${videoThumbnailKey}`,
      tipo: 'application/vnd.apple.mpegurl' as const,
      inicioSeg,
      finSeg,
      expiraEn: expiraEn.toISOString(),
      cookies,
      cookiePath: `/media/${prefijo.slice('media/'.length)}`,
    };
  }

  /** HU-25: reproduce la fuente original aunque la pregunta ya no pertenezca a una cápsula. */
  async obtenerPorMaterial(s: UsuarioSesion, cursoId: string, materialId: string) {
    const curso = await this.db.capacitacion.findFirst({
      where: await this.filtro(s, cursoId),
      select: { id: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const material = await this.db.materialCapacitacion.findFirst({
      where: { id: materialId, capacitacionId: cursoId },
      select: {
        id: true,
        estado: true,
        extension: true,
        claveS3: true,
        videoEstado: true,
        videoMotivo: true,
        videoManifestKey: true,
        videoThumbnailKey: true,
      },
    });
    if (!material) throw new NotFoundException('Material de video no encontrado.');
    if (material.estado !== 'LISTO')
      return {
        capsula: null,
        estado: 'PROCESANDO' as const,
        motivo: null,
        url: null,
        thumbnailUrl: null,
        tipo: 'application/vnd.apple.mpegurl' as const,
        inicioSeg: 0,
        finSeg: 0,
        expiraEn: null,
      };
    if (material.videoEstado === 'NO_APLICA') {
      const { firmadoEn, segundos, expiraEn } = ventanaFirma();
      return {
        capsula: null,
        estado: 'LISTO' as const,
        motivo: null,
        url: await this.almacen.firmarLectura(material.claveS3, firmadoEn, segundos),
        thumbnailUrl: null,
        tipo: material.extension === 'mov' ? ('video/quicktime' as const) : ('video/mp4' as const),
        inicioSeg: 0,
        finSeg: 0,
        expiraEn: expiraEn.toISOString(),
      };
    }
    if (material.videoEstado === 'ERROR')
      return {
        capsula: null,
        estado: 'ERROR' as const,
        motivo: material.videoMotivo,
        url: null,
        thumbnailUrl: null,
        tipo: 'application/vnd.apple.mpegurl' as const,
        inicioSeg: 0,
        finSeg: 0,
        expiraEn: null,
      };
    if (
      material.videoEstado !== 'LISTO' ||
      !material.videoManifestKey ||
      !material.videoThumbnailKey
    )
      return {
        capsula: null,
        estado: 'PROCESANDO' as const,
        motivo: null,
        url: null,
        thumbnailUrl: null,
        tipo: 'application/vnd.apple.mpegurl' as const,
        inicioSeg: 0,
        finSeg: 0,
        expiraEn: null,
      };
    const domain = process.env.CLOUDFRONT_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const keyPairId = process.env.CLOUDFRONT_MEDIA_KEY_PAIR_ID;
    const privateKey = process.env.CLOUDFRONT_MEDIA_PRIVATE_KEY;
    if (!domain || !keyPairId || !privateKey)
      throw new ServiceUnavailableException('La entrega segura de video no está configurada.');
    const prefijo = material.videoManifestKey.slice(
      0,
      material.videoManifestKey.lastIndexOf('/') + 1,
    );
    const expiraEn = new Date(Date.now() + 60 * 60_000);
    const policy = JSON.stringify({
      Statement: [
        {
          Resource: `https://${domain}/media/${prefijo.slice('media/'.length)}*`,
          Condition: { DateLessThan: { 'AWS:EpochTime': Math.floor(expiraEn.getTime() / 1000) } },
        },
      ],
    });
    const cookies = getSignedCookies({ keyPairId, privateKey, policy });
    return {
      capsula: null,
      estado: 'LISTO' as const,
      motivo: null,
      url: `https://${domain}/${material.videoManifestKey}`,
      thumbnailUrl: `https://${domain}/${material.videoThumbnailKey}`,
      tipo: 'application/vnd.apple.mpegurl' as const,
      inicioSeg: 0,
      finSeg: 0,
      expiraEn: expiraEn.toISOString(),
      cookies,
      cookiePath: `/media/${prefijo.slice('media/'.length)}`,
    };
  }
}
