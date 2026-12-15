import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const RECIENTES = 20;

/** HU-03: notificaciones dentro del sistema. Cada usuario ve solo las suyas. */
@Injectable()
export class NotificacionesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(usuarioId: string) {
    const [items, noLeidas] = await Promise.all([
      this.prisma.notificacion.findMany({
        where: { usuarioId },
        orderBy: { creadaEn: 'desc' },
        take: RECIENTES,
        select: {
          id: true,
          tipo: true,
          titulo: true,
          mensaje: true,
          leidaEn: true,
          creadaEn: true,
          capacitacionId: true,
        },
      }),
      this.prisma.notificacion.count({ where: { usuarioId, leidaEn: null } }),
    ]);
    return {
      items: items.map(({ leidaEn, ...n }) => ({ ...n, leida: leidaEn !== null })),
      noLeidas,
    };
  }

  async marcarLeida(usuarioId: string, id: string) {
    const n = await this.prisma.notificacion.findFirst({
      where: { id, usuarioId },
      select: { id: true },
    });
    // 404 también si es de otro usuario: no se revela que existe.
    if (!n) throw new NotFoundException('La notificación no existe');
    await this.prisma.notificacion.updateMany({
      where: { id, usuarioId, leidaEn: null },
      data: { leidaEn: new Date() },
    });
    return this.listar(usuarioId);
  }

  async marcarTodas(usuarioId: string) {
    await this.prisma.notificacion.updateMany({
      where: { usuarioId, leidaEn: null },
      data: { leidaEn: new Date() },
    });
    return this.listar(usuarioId);
  }
}
