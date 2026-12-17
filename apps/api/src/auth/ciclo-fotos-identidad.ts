import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenFotosIdentidad, type FotosPreparadas } from './almacen-fotos-identidad';

type Titular = { empresaId: string; usuarioId: string };
type Referencia = Titular & { objetoId: string; bucket: string };
export type FotosS3 = Awaited<ReturnType<AlmacenFotosIdentidad['guardar']>>;
const MINUTO = 60_000;

@Injectable()
export class CicloFotosIdentidad implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CicloFotosIdentidad.name);
  private timer?: NodeJS.Timeout;
  private ocupado = false;

  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenFotosIdentidad,
  ) {}

  onModuleInit() {
    if (!this.almacen.bucket || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      void this.reintentar().catch(() =>
        this.logger.warn('No se pudo consultar la limpieza de identidad.'),
      );
    }, MINUTO);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async guardar(
    titular: Titular,
    fotos: FotosPreparadas,
    anterior: string | null,
    escribir: (tx: Prisma.TransactionClient, datos: FotosS3) => Promise<{ count: number }>,
    verificar = false,
  ) {
    const bucket = this.almacen.bucket;
    if (!bucket) throw new ServiceUnavailableException('Configura el bucket privado de identidad.');
    const referencia = {
      empresaId: titular.empresaId,
      usuarioId: titular.usuarioId,
      bucket,
      objetoId: randomUUID(),
    };
    // Registrar antes de subir para que la limpieza sobreviva a errores y reinicios de la API.
    await this.db.limpiezaFotoIdentidad.create({
      data: { ...referencia, disponibleEn: new Date(Date.now() + 10 * MINUTO) },
    });
    let subidaCompleta = false;
    try {
      const datos = await this.almacen.guardar(titular, referencia.objetoId, fotos);
      subidaCompleta = true;
      if (verificar) await this.almacen.verificarCopia(titular, referencia.objetoId, fotos);
      await this.db.$transaction(async (tx) => {
        const reserva = await tx.limpiezaFotoIdentidad.deleteMany({
          where: { ...referencia, retirando: false },
        });
        if (!reserva.count || !(await escribir(tx, datos)).count) {
          throw new ConflictException('El estado de tu solicitud cambió. Actualiza la página.');
        }
        if (anterior) {
          await tx.limpiezaFotoIdentidad.create({
            data: { ...referencia, objetoId: anterior, disponibleEn: new Date() },
          });
        }
      });
    } catch (error) {
      await this.limpiar(referencia, true, !subidaCompleta);
      throw error;
    }
    if (anterior) await this.limpiar({ ...referencia, objetoId: anterior }, true);
  }

  private async limpiar(referencia: Referencia, inmediato = false, confirmarBorrado = false) {
    try {
      const ahora = new Date();
      const reclamo = await this.db.limpiezaFotoIdentidad.updateMany({
        where: {
          ...referencia,
          OR: [{ disponibleEn: { lte: ahora } }, ...(inmediato ? [{ retirando: false }] : [])],
        },
        // La concesión permite reintentar si el proceso muere durante el borrado.
        data: { retirando: true, disponibleEn: new Date(ahora.getTime() + MINUTO) },
      });
      if (!reclamo.count) return;
      const { objetoId, empresaId, usuarioId } = referencia;
      const vigente = await this.db.envioIdentidad.findFirst({
        where: { objetoId, empresaId, usuarioId },
        select: { objetoId: true },
      });
      if (vigente || (await this.almacen.descartar(referencia, objetoId))) {
        // Una carga sin respuesta puede haberse aceptado después del primer borrado.
        if (confirmarBorrado && !vigente) {
          await this.db.limpiezaFotoIdentidad.updateMany({
            where: referencia,
            data: { disponibleEn: new Date(Date.now() + 10 * MINUTO) },
          });
        } else {
          await this.db.limpiezaFotoIdentidad.deleteMany({ where: referencia });
        }
        return;
      }
    } catch {
      // Una reserva pendiente permite recuperarse incluso si PostgreSQL no responde.
    }
    this.logger.warn('Quedó pendiente un borrado de fotos de identidad.');
  }

  async reintentar() {
    const bucket = this.almacen.bucket;
    if (!bucket || this.ocupado) return;
    this.ocupado = true;
    try {
      const pendientes = await this.db.withTenantContext(null, true, () =>
        this.db.limpiezaFotoIdentidad.findMany({
          where: { bucket, disponibleEn: { lte: new Date() } },
          orderBy: [{ disponibleEn: 'asc' }, { objetoId: 'asc' }],
          select: { bucket: true, objetoId: true, empresaId: true, usuarioId: true },
          take: 20,
        }),
      );
      for (const pendiente of pendientes) {
        await this.db.withTenantContext(pendiente.empresaId, false, () => this.limpiar(pendiente));
      }
    } finally {
      this.ocupado = false;
    }
  }
}
