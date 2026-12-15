import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, sep } from 'node:path';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';
import { tiempoTransferenciaMs, validarPartes } from './politica';
import { motivoSeguro } from './errores';
import { esFalloInesperado, reportarError } from '../observabilidad/reportar';
import { Prisma } from '../generated/prisma/client';

@Injectable()
export class MaterialesWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private readonly logger = new Logger(MaterialesWorker.name);
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}
  onModuleInit() {
    if (!process.env.S3_MATERIALES_BUCKET || process.env.MATERIALES_WORKER === 'false') return;
    this.timer = setInterval(() => {
      void this.tick().catch(() =>
        this.logger.error(
          'No se pudo consultar la cola de materiales. Verifica la base de datos y su migración.',
        ),
      );
    }, 5000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private plataforma<T>(action: () => Promise<T>) {
    return this.db.withTenantContext(null, true, action);
  }

  async tick() {
    if (this.ocupado) return;
    this.ocupado = true;
    let temporal: string | undefined;
    try {
      const m = await this.plataforma(() =>
        this.db.materialCapacitacion.findFirst({
          where: {
            estado: { in: ['COMPLETANDO', 'PROCESANDO'] },
            OR: [{ leaseHasta: null }, { leaseHasta: { lt: new Date() } }],
          },
          orderBy: { creadoEn: 'asc' },
        }),
      );
      if (!m) return;
      const token = randomUUID();
      const claim = await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: {
            id: m.id,
            estado: m.estado,
            OR: [{ leaseHasta: null }, { leaseHasta: { lt: new Date() } }],
          },
          data: {
            leaseToken: token,
            // La descarga de un archivo grande (hasta 5 GB) puede superar los 10 minutos base.
            leaseHasta: new Date(Date.now() + 10 * 60_000 + tiempoTransferenciaMs(Number(m.bytes))),
          },
        }),
      );
      if (!claim.count) return;
      try {
        if (m.estado === 'COMPLETANDO') {
          // Si S3 completó antes de que la API se reiniciara, recuperar el objeto ya existente.
          let bytes = await this.almacen.existe(m.claveS3);
          if (bytes === null) {
            if (!m.uploadId) throw new Error('La sesión de subida no existe.');
            const partes = await this.almacen.partes(m.claveS3, m.uploadId);
            validarPartes(partes, Number(m.bytes), m.hashes as string[]);
            await this.almacen.completar(m.claveS3, m.uploadId, partes);
            bytes = await this.almacen.existe(m.claveS3);
          }
          if (bytes !== Number(m.bytes))
            throw new Error('El tamaño final no coincide con el archivo seleccionado.');
          await this.plataforma(() =>
            this.db.materialCapacitacion.updateMany({
              where: { id: m.id, leaseToken: token },
              data: { estado: 'PROCESANDO' },
            }),
          );
        }
        temporal = await mkdtemp(join(tmpdir(), 'apollo-material-'));
        const archivo = join(temporal, `original.${m.extension}`);
        await this.almacen.descargar(m.claveS3, archivo, Number(m.bytes));
        const { stdout } = await promisify(execFile)(
          process.execPath,
          [
            '--max-old-space-size=3072',
            resolve(__dirname, '../../scripts/inspeccionar-material.cjs'),
            archivo,
            m.extension,
          ],
          { timeout: 180_000, maxBuffer: 1024 * 1024, windowsHide: true },
        );
        const resultado = JSON.parse(stdout) as {
          ok: boolean;
          motivo?: string;
          metadatos?: Prisma.InputJsonObject;
        };
        if (!resultado.ok || !resultado.metadatos)
          throw new Error(resultado.motivo || 'El archivo no se pudo verificar.');
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: { id: m.id, leaseToken: token },
            data: {
              estado: 'LISTO',
              motivo: null,
              metadatos: resultado.metadatos,
              leaseHasta: null,
              leaseToken: null,
              // HU-20: los documentos quedan en cola para generar sus diapositivas.
              renderEstado: ['pdf', 'ppt', 'pptx'].includes(m.extension)
                ? 'PENDIENTE'
                : 'NO_APLICA',
              renderIntentos: 0,
              videoEstado: ['mp4', 'mov'].includes(m.extension) ? 'PENDIENTE' : 'NO_APLICA',
              videoIntentos: 0,
              transcripcionEstado:
                ['mp4', 'mov'].includes(m.extension) &&
                (resultado.metadatos as { tieneAudio?: boolean }).tieneAudio !== false
                  ? 'PENDIENTE'
                  : 'NO_APLICA',
              transcripcionMotivo: null,
              transcripcionJobName: null,
              transcripcionIntentos: 0,
              transcripcionLeaseHasta: null,
              transcripcionLeaseToken: null,
              transcripcionAudioKey: null,
              transcripcionDisponible: false,
              transcripcion: Prisma.DbNull,
            },
          }),
        );
      } catch (e) {
        // HT-25: los archivos rechazados por validación no son errores a investigar.
        if (esFalloInesperado(e)) {
          reportarError(e, { etapa: 'verificacion', material_id: m.id, empresa_id: m.empresaId });
        }
        const motivo = motivoSeguro(
          e,
          'No se pudo completar la verificación del archivo. Reintenta; si persiste, contacta al administrador.',
          'La verificación excedió el tiempo o los recursos disponibles. Reintenta o divide el material.',
        );
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: { id: m.id, leaseToken: token },
            data: { estado: 'ERROR', motivo, leaseHasta: null, leaseToken: null },
          }),
        );
      }
    } finally {
      try {
        if (
          temporal &&
          resolve(temporal).startsWith(resolve(tmpdir()) + sep) &&
          temporal.includes('apollo-material-')
        ) {
          await rm(temporal, { recursive: true, force: true });
        }
      } finally {
        this.ocupado = false;
      }
    }
  }
}
