import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { exigirEditable, filtroCapacitacion } from '../capacitaciones/acceso';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { LimitesService } from '../limites/limites.service';
import { AlmacenMaterial } from './almacen';
import { IniciarMaterialDto } from './materiales.dto';
import { PARTE_BYTES, validarArchivo, validarPartes } from './politica';
import type { MaterialCapacitacion } from '../generated/prisma/client';
import { Prisma } from '../generated/prisma/client';
import { MAX_CARACTERES_TRANSCRIPCION, type GuardarTranscripcionDto } from './transcripcion.dto';
import { necesitaReproceso, type ManifiestoRender } from './render';

type MaterialPublicable = Pick<
  MaterialCapacitacion,
  | 'id'
  | 'clienteId'
  | 'nombre'
  | 'extension'
  | 'bytes'
  | 'estado'
  | 'motivo'
  | 'metadatos'
  | 'hashes'
  | 'creadoEn'
  | 'renderEstado'
  | 'renderMotivo'
  | 'render'
  | 'transcripcionDisponible'
  | 'transcripcionEstado'
  | 'transcripcionMotivo'
  | 'transcripcionAudioKey'
  | 'videoEstado'
  | 'videoMotivo'
  | 'videoJobId'
  | 'videoManifestKey'
  | 'videoThumbnailKey'
  | 'videoIntentos'
>;

export function publico(m: MaterialPublicable) {
  return {
    id: m.id,
    clienteId: m.clienteId,
    nombre: m.nombre,
    extension: m.extension,
    // BIGINT en la base (DEF-09); hasta 5 GB cabe sin pérdida en un número.
    bytes: Number(m.bytes),
    estado: m.estado,
    motivo: m.motivo,
    metadatos: m.metadatos,
    hashes: m.hashes,
    creadoEn: m.creadoEn,
    renderEstado: m.renderEstado,
    renderMotivo: m.renderMotivo,
    // DEF-184: un render anterior a 5120 px se puede volver a generar aunque esté listo.
    renderReprocesable:
      m.renderEstado === 'LISTO' && necesitaReproceso(m.render as ManifiestoRender | null),
    transcripcionDisponible: m.transcripcionDisponible,
    transcripcionEstado: m.transcripcionEstado,
    transcripcionMotivo: m.transcripcionMotivo,
    transcripcionReintentable: m.extension !== 'mov' || m.transcripcionAudioKey !== null,
    videoEstado: m.videoEstado,
    videoMotivo: m.videoMotivo,
    videoJobId: m.videoJobId,
    videoIntentos: m.videoIntentos,
    videoManifestKey: m.videoManifestKey,
    videoThumbnailKey: m.videoThumbnailKey,
  };
}
@Injectable()
export class MaterialesService {
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
    private readonly limites: LimitesService,
  ) {}

  async curso(s: UsuarioSesion, id: string, editar = false) {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(s, id),
      include: { empresa: { select: { maxArchivoBytes: true } } },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (editar)
      exigirEditable(
        curso.estado,
        'Solo puedes modificar el material de un borrador o una capacitación observada.',
      );
    return curso;
  }
  async listar(s: UsuarioSesion, id: string) {
    const curso = await this.curso(s, id);
    const materiales = await this.db.materialCapacitacion.findMany({
      where: { capacitacionId: id },
      orderBy: { creadoEn: 'desc' },
      select: {
        id: true,
        clienteId: true,
        nombre: true,
        extension: true,
        bytes: true,
        estado: true,
        motivo: true,
        metadatos: true,
        hashes: true,
        creadoEn: true,
        renderEstado: true,
        renderMotivo: true,
        transcripcionDisponible: true,
        transcripcionEstado: true,
        transcripcionMotivo: true,
        transcripcionAudioKey: true,
        videoEstado: true,
        videoMotivo: true,
        videoJobId: true,
        videoManifestKey: true,
        videoThumbnailKey: true,
        videoIntentos: true,
      },
    });
    /*
     * DEF-184: para saber si un render se puede volver a generar basta con sus anchos.
     * El manifiesto entero no entra en el `select` de arriba a propósito: lleva una
     * vista previa por página, así que son cientos de KB por material en un listado
     * que la pantalla consulta cada pocos segundos mientras hay conversiones en curso.
     */
    const anchos = await this.db.$queryRaw<{ id: string; anchos: number[] | null }[]>`
      SELECT id, render->'anchos' AS anchos
      FROM materiales_capacitacion
      WHERE capacitacion_id = ${id}::uuid AND render IS NOT NULL
    `;
    const anchosPorMaterial = new Map(anchos.map((f) => [f.id, f.anchos]));
    return {
      capacitacion: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
      },
      maxArchivoBytes: Number(curso.empresa.maxArchivoBytes),
      parteBytes: PARTE_BYTES,
      materiales: materiales.map((m) => {
        const suyos = anchosPorMaterial.get(m.id);
        return publico({ ...m, render: suyos ? { anchos: suyos } : null });
      }),
    };
  }
  async guardarTranscripcion(
    s: UsuarioSesion,
    cursoId: string,
    id: string,
    dto: GuardarTranscripcionDto,
  ) {
    const curso = await this.curso(s, cursoId, true);
    const material = await this.db.materialCapacitacion.findFirst({
      where: { id, capacitacionId: cursoId, empresaId: curso.empresaId },
      select: { id: true, extension: true, estado: true, metadatos: true },
    });
    if (!material) throw new NotFoundException('Material no encontrado.');
    if (!['mp4', 'mov'].includes(material.extension) || material.estado !== 'LISTO')
      throw new ConflictException('Solo se puede transcribir un video listo.');
    const duracion = Number(
      (material.metadatos as Record<string, unknown> | null)?.duracionSegundos,
    );
    if (!Number.isFinite(duracion) || duracion <= 0)
      throw new ConflictException('No se conoce la duración del video.');
    const caracteres = dto.segmentos.reduce((total, segmento) => total + segmento.texto.length, 0);
    if (caracteres > MAX_CARACTERES_TRANSCRIPCION)
      throw new BadRequestException(
        `La transcripción no puede superar ${MAX_CARACTERES_TRANSCRIPCION.toLocaleString('es-PE')} caracteres.`,
      );
    let anterior = -1;
    for (const [indice, segmento] of dto.segmentos.entries()) {
      if (
        !segmento.texto.trim() ||
        segmento.inicioSeg >= segmento.finSeg ||
        segmento.finSeg > duracion ||
        segmento.inicioSeg < anterior
      )
        throw new BadRequestException(
          `El segmento ${indice + 1} de la transcripción tiene tiempos o texto inválidos.`,
        );
      anterior = segmento.inicioSeg;
    }
    await this.db.materialCapacitacion.update({
      where: { id },
      data: {
        transcripcion: dto.segmentos as unknown as Prisma.InputJsonValue,
        transcripcionDisponible: true,
        transcripcionEstado: 'LISTO',
        transcripcionMotivo: null,
        transcripcionJobName: null,
        transcripcionLeaseHasta: null,
        transcripcionLeaseToken: null,
      },
    });
    return { materialId: id, segmentos: dto.segmentos.length, disponible: true };
  }
  async reintentarTranscripcion(s: UsuarioSesion, cursoId: string, id: string) {
    const material = await this.material(s, cursoId, id, true);
    if (material.transcripcionEstado !== 'ERROR') {
      throw new ConflictException('La transcripción de este material no está en error.');
    }
    if (material.extension === 'mov' && !material.transcripcionAudioKey) {
      throw new ConflictException(
        'No se pudo preparar el audio. Reintenta el procesamiento del video.',
      );
    }
    await this.db.materialCapacitacion.updateMany({
      where: { id, transcripcionEstado: 'ERROR' },
      data: {
        transcripcionEstado: 'PENDIENTE',
        transcripcionMotivo: null,
        transcripcionJobName: null,
        transcripcionIntentos: 0,
        transcripcionProcesandoDesde: null,
        transcripcionLeaseHasta: null,
        transcripcionLeaseToken: null,
        transcripcionDisponible: false,
        transcripcion: Prisma.DbNull,
      },
    });
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }
  async iniciar(s: UsuarioSesion, id: string, dto: IniciarMaterialDto) {
    const curso = await this.curso(s, id, true);
    const extension = validarArchivo(
      dto.nombre,
      dto.bytes,
      dto.hashes,
      Number(curso.empresa.maxArchivoBytes),
    );
    let m = await this.db.materialCapacitacion.findUnique({
      where: {
        capacitacionId_clienteId: {
          capacitacionId: id,
          clienteId: dto.clienteId,
        },
      },
    });
    if (!m) {
      const materialId = randomUUID();
      try {
        // HU-03: el archivo reserva su espacio al iniciar; se libera si se cancela.
        m = await this.limites.conLimite(curso.empresaId, 'ALMACENAMIENTO', dto.bytes, (tx) =>
          tx.materialCapacitacion.create({
            data: {
              id: materialId,
              empresaId: curso.empresaId,
              capacitacionId: id,
              creadoPorId: s.id,
              clienteId: dto.clienteId,
              nombre: dto.nombre,
              extension,
              bytes: dto.bytes,
              hashes: dto.hashes,
              claveS3: `empresas/${s.empresaId}/capacitaciones/${id}/${materialId}.${extension}`,
            },
          }),
        );
      } catch (e) {
        if ((e as { code?: string }).code !== 'P2002') throw e;
        m = await this.db.materialCapacitacion.findUniqueOrThrow({
          where: {
            capacitacionId_clienteId: {
              capacitacionId: id,
              clienteId: dto.clienteId,
            },
          },
        });
      }
    }
    if (
      Number(m.bytes) !== dto.bytes ||
      m.nombre !== dto.nombre ||
      JSON.stringify(m.hashes) !== JSON.stringify(dto.hashes)
    )
      throw new ConflictException('La carga corresponde a otro archivo.');
    if (m.estado === 'INICIANDO') {
      const token = randomUUID();
      const tomado = await this.db.materialCapacitacion.updateMany({
        where: {
          id: m.id,
          estado: 'INICIANDO',
          OR: [{ leaseHasta: null }, { leaseHasta: { lt: new Date() } }],
        },
        data: { leaseToken: token, leaseHasta: new Date(Date.now() + 120_000) },
      });
      if (!tomado.count)
        throw new ConflictException('La carga se está iniciando. Reintenta en unos segundos.');
      try {
        const uploadId = await this.almacen.iniciar(m.claveS3);
        const guardado = await this.db.materialCapacitacion.updateMany({
          where: { id: m.id, leaseToken: token },
          data: {
            uploadId,
            estado: 'SUBIENDO',
            leaseHasta: null,
            leaseToken: null,
          },
        });
        if (!guardado.count) {
          await this.almacen.cancelar(m.claveS3, uploadId);
          throw new ConflictException('Reintenta la carga.');
        }
      } catch (e) {
        await this.db.materialCapacitacion.updateMany({
          where: { id: m.id, leaseToken: token },
          data: { leaseHasta: null, leaseToken: null },
        });
        throw e;
      }
      m = await this.db.materialCapacitacion.findUniqueOrThrow({
        where: { id: m.id },
      });
    }
    return publico(m);
  }
  private async material(s: UsuarioSesion, cursoId: string, id: string, editar = false) {
    await this.curso(s, cursoId, editar);
    const m = await this.db.materialCapacitacion.findFirst({
      where: { id, capacitacionId: cursoId },
    });
    if (!m) throw new NotFoundException('Material no encontrado.');
    return m;
  }
  async estado(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id);
    const partes =
      m.estado === 'SUBIENDO' && m.uploadId ? await this.almacen.partes(m.claveS3, m.uploadId) : [];
    return {
      ...publico(m),
      partes: partes.map((p) => ({ numero: p.numero, bytes: p.bytes })),
    };
  }
  async firmar(s: UsuarioSesion, cursoId: string, id: string, numero: number) {
    const m = await this.material(s, cursoId, id, true);
    if (m.estado !== 'SUBIENDO' || !m.uploadId)
      throw new ConflictException('La carga ya no admite partes.');
    const hashes = m.hashes as string[];
    if (!Number.isInteger(numero) || numero < 1 || numero > hashes.length)
      throw new BadRequestException('Número de parte inválido.');
    const url = await this.almacen.firmar(m.claveS3, m.uploadId, numero, hashes[numero - 1]);
    return { url, checksum: hashes[numero - 1] };
  }
  async completar(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id, true);
    if (['COMPLETANDO', 'PROCESANDO', 'LISTO'].includes(m.estado)) return publico(m);
    if (m.estado !== 'SUBIENDO' || !m.uploadId)
      throw new ConflictException('Esta carga no se puede completar.');
    validarPartes(
      await this.almacen.partes(m.claveS3, m.uploadId),
      Number(m.bytes),
      m.hashes as string[],
    );
    // La fila persistente es también el trabajo pendiente: no existe ventana entre guardar y encolar.
    await this.db.materialCapacitacion.updateMany({
      where: { id, estado: 'SUBIENDO' },
      data: { estado: 'COMPLETANDO', motivo: null },
    });
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }
  async cancelar(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id, true);
    if (m.estado === 'CANCELADO') {
      if (m.uploadId) await this.almacen.cancelar(m.claveS3, m.uploadId);
      return publico(m);
    }
    if (m.estado !== 'SUBIENDO')
      throw new ConflictException('Solo se puede cancelar una subida en curso.');
    // Si completar ganó la carrera, no abortar su multipart.
    const r = await this.db.materialCapacitacion.updateMany({
      where: { id, estado: 'SUBIENDO' },
      data: { estado: 'CANCELADO' },
    });
    if (!r.count) throw new ConflictException('El archivo ya se está procesando.');
    if (m.uploadId) await this.almacen.cancelar(m.claveS3, m.uploadId);
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }
  /**
   * HU-20: vuelve a poner en cola la generación de diapositivas que terminó en error.
   *
   * DEF-184: también la de un material ya LISTO cuyo render es anterior a la versión
   * de 5120 px, porque sin ella no se puede ampliar con nitidez en pantallas densas
   * (CA2). Mientras se vuelve a generar, el visor sigue mostrando el render anterior.
   */
  async reintentarRender(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id);
    const reprocesable =
      m.renderEstado === 'LISTO' && necesitaReproceso(m.render as ManifiestoRender | null);
    if (m.renderEstado !== 'ERROR' && !reprocesable)
      throw new ConflictException(
        m.renderEstado === 'LISTO'
          ? 'Estas diapositivas ya están en la mejor calidad disponible.'
          : 'Las diapositivas de este material no están en error.',
      );
    await this.db.materialCapacitacion.updateMany({
      where: { id, renderEstado: m.renderEstado },
      data: {
        renderEstado: 'PENDIENTE',
        renderMotivo: null,
        renderIntentos: 0,
        renderLeaseHasta: null,
        renderLeaseToken: null,
      },
    });
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }
  async reintentar(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id, true);
    if (m.estado !== 'ERROR') throw new ConflictException('El material no está en Error.');
    await this.db.materialCapacitacion.updateMany({
      where: { id, estado: 'ERROR' },
      data: {
        estado: 'COMPLETANDO',
        motivo: null,
        leaseHasta: null,
        leaseToken: null,
      },
    });
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }

  async reintentarVideo(s: UsuarioSesion, cursoId: string, id: string) {
    const m = await this.material(s, cursoId, id);
    if (m.videoEstado === 'LISTO')
      return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
    if (m.videoEstado !== 'ERROR')
      throw new ConflictException('La conversión de video no está en error ni terminada.');
    if (m.estado !== 'LISTO' || !['mp4', 'mov'].includes(m.extension))
      throw new ConflictException('El video todavía no está listo para volver a procesarse.');
    await this.db.materialCapacitacion.updateMany({
      where: { id, videoEstado: 'ERROR' },
      data: {
        videoEstado: 'PENDIENTE',
        videoMotivo: null,
        videoJobId: null,
        videoManifestKey: null,
        videoThumbnailKey: null,
        videoProcesandoDesde: null,
        videoIntentos: 0,
        videoLeaseHasta: null,
        videoLeaseToken: null,
      },
    });
    return publico(await this.db.materialCapacitacion.findUniqueOrThrow({ where: { id } }));
  }
}
