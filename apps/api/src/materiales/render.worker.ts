import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { AlmacenMaterial } from './almacen';
import { motivoSeguro } from './errores';
import { esFalloInesperado, reportarError } from '../observabilidad/reportar';
import {
  ANCHO_DENSO,
  CACHE_IMAGEN,
  claveImagen,
  densaEnHoja,
  MAX_INTENTOS_RENDER,
  prefijoRender,
  validarManifiesto,
  type ManifiestoRender,
} from './render';

const LEASE_MS = 20 * 60_000;
const TIEMPO_RENDER = 15 * 60_000;
const SUBIDAS_PARALELAS = 6;

/**
 * HU-20: convierte PDF/PPT/PPTX ya verificados en imágenes WebP por diapositiva y
 * las publica en S3. Usa la fila como cola durable con concesión temporal, igual
 * que MaterialesWorker, pero con su propio estado para no bloquear el material.
 */
@Injectable()
export class RenderWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  private readonly logger = new Logger(RenderWorker.name);
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  onModuleInit() {
    if (
      !process.env.S3_MATERIALES_BUCKET ||
      process.env.MATERIALES_WORKER === 'false' ||
      process.env.RENDER_WORKER === 'false'
    )
      return;
    this.timer = setInterval(() => {
      void this.tick().catch(() =>
        this.logger.error('No se pudo consultar la cola de diapositivas.'),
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
      const libre = {
        OR: [{ renderLeaseHasta: null }, { renderLeaseHasta: { lt: new Date() } }],
      };
      const m = await this.plataforma(() =>
        this.db.materialCapacitacion.findFirst({
          where: {
            estado: 'LISTO',
            renderEstado: { in: ['PENDIENTE', 'PROCESANDO'] },
            ...libre,
          },
          orderBy: { actualizadoEn: 'asc' },
        }),
      );
      if (!m) return;
      const token = randomUUID();
      // PROCESANDO con la concesión vencida = el proceso anterior murió: cuenta como intento.
      const claim = await this.plataforma(() =>
        this.db.materialCapacitacion.updateMany({
          where: { id: m.id, renderEstado: m.renderEstado, ...libre },
          data: {
            renderEstado: 'PROCESANDO',
            renderLeaseToken: token,
            renderLeaseHasta: new Date(Date.now() + LEASE_MS),
            renderIntentos: { increment: 1 },
          },
        }),
      );
      if (!claim.count) return;
      const mio = { id: m.id, renderLeaseToken: token };
      if (m.renderIntentos + 1 > MAX_INTENTOS_RENDER) {
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: mio,
            data: {
              renderEstado: 'ERROR',
              renderMotivo:
                'No se pudieron generar las diapositivas tras varios intentos. Revisa el archivo y reintenta.',
              renderLeaseHasta: null,
              renderLeaseToken: null,
            },
          }),
        );
        return;
      }
      try {
        temporal = await mkdtemp(join(tmpdir(), 'apollo-render-'));
        const archivo = join(temporal, `original.${m.extension}`);
        const salida = join(temporal, 'salida');
        await this.almacen.descargar(m.claveS3, archivo, Number(m.bytes));
        const { stdout } = await promisify(execFile)(
          process.execPath,
          [
            '--max-old-space-size=3072',
            resolve(__dirname, '../../scripts/renderizar-diapositivas.mjs'),
            archivo,
            m.extension,
            salida,
          ],
          {
            timeout: TIEMPO_RENDER,
            maxBuffer: 16 * 1024 * 1024,
            windowsHide: true,
          },
        );
        const r = JSON.parse(stdout) as {
          ok: boolean;
          motivo?: string;
          manifiesto?: unknown;
        };
        if (!r.ok) throw new Error(r.motivo || 'No se pudieron generar las diapositivas.');
        const base = validarManifiesto(r.manifiesto);

        // Cada render escribe en una carpeta nueva: las URLs anteriores nunca sirven contenido mezclado.
        const prefijo = prefijoRender(m.claveS3, m.id, token.slice(0, 8));
        const subidas: (() => Promise<void>)[] = [];
        for (let n = 1; n <= base.paginas; n++) {
          // DEF-42: la versión de 5120 px solo existe en las páginas que la generaron.
          const densa = densaEnHoja(base, base.hojas[n - 1]);
          for (const ancho of base.anchos) {
            if (ancho === ANCHO_DENSO && !densa) continue;
            subidas.push(() =>
              this.almacen.subir(
                claveImagen(prefijo, n, ancho),
                join(salida, 'paginas', `${n}-${ancho}.webp`),
                'image/webp',
                CACHE_IMAGEN,
              ),
            );
          }
        }
        subidas.push(() =>
          this.almacen.subir(
            `${prefijo}texto.json`,
            join(salida, 'texto.json'),
            'application/json',
            CACHE_IMAGEN,
          ),
        );
        await enParalelo(subidas, SUBIDAS_PARALELAS);

        const manifiesto: ManifiestoRender = { ...base, prefijo };
        // En PPT no se podía contar las diapositivas: ahora sí se conoce el total.
        const metadatos = {
          ...((m.metadatos as Prisma.JsonObject | null) ?? {}),
          ...(m.extension === 'pdf' ? {} : { diapositivas: base.paginas }),
        };
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: mio,
            data: {
              renderEstado: 'LISTO',
              renderMotivo: null,
              render: manifiesto as unknown as Prisma.InputJsonObject,
              metadatos,
              renderLeaseHasta: null,
              renderLeaseToken: null,
            },
          }),
        );
      } catch (e) {
        // HT-25: los archivos rechazados por validación no son errores a investigar.
        if (esFalloInesperado(e)) {
          reportarError(e, { etapa: 'diapositivas', material_id: m.id, empresa_id: m.empresaId });
        }
        const motivo = motivoSeguro(
          e,
          'No se pudieron generar las diapositivas. Reintenta; si persiste, contacta al administrador.',
          'La generación de diapositivas excedió el tiempo o los recursos disponibles. Divide el material o reintenta.',
        );
        await this.plataforma(() =>
          this.db.materialCapacitacion.updateMany({
            where: mio,
            data: {
              renderEstado: 'ERROR',
              renderMotivo: motivo,
              renderLeaseHasta: null,
              renderLeaseToken: null,
            },
          }),
        );
      }
    } finally {
      try {
        if (
          temporal &&
          resolve(temporal).startsWith(resolve(tmpdir()) + sep) &&
          temporal.includes('apollo-render-')
        ) {
          await rm(temporal, { recursive: true, force: true });
        }
      } finally {
        this.ocupado = false;
      }
    }
  }
}

/** Ejecuta las tareas con un máximo de `limite` simultáneas; falla en el primer error. */
export async function enParalelo(tareas: (() => Promise<void>)[], limite: number) {
  let siguiente = 0;
  const hilo = async () => {
    while (siguiente < tareas.length) await tareas[siguiente++]();
  };
  await Promise.all(Array.from({ length: Math.min(limite, tareas.length) }, hilo));
}
