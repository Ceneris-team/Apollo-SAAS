import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../auth/decoradores';
import { CrearCapacitacionDto } from './crear-capacitacion.dto';
@Injectable()
export class CapacitacionesService {
  constructor(private readonly prisma: PrismaService) {}
  private empresa(sesion: UsuarioSesion) {
    if (
      !sesion.empresaId ||
      !['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'].includes(sesion.rol)
    ) {
      throw new ForbiddenException(
        'No tienes permiso para gestionar capacitaciones',
      );
    }
    return sesion.empresaId;
  }
  listar(sesion: UsuarioSesion) {
    const empresaId = this.empresa(sesion);
    return this.prisma.capacitacion.findMany({
      where: {
        empresaId,
        ...(sesion.rol === 'SUPERVISOR' ? { creadoPorId: sesion.id } : {}),
      },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
    });
  }
  crear(sesion: UsuarioSesion, dto: CrearCapacitacionDto) {
    const empresaId = this.empresa(sesion);
    return this.prisma.capacitacion.create({
      data: {
        empresaId,
        creadoPorId: sesion.id,
        estado: 'DRAFT',
        titulo: dto.titulo,
        descripcion: dto.descripcion,
        categoria: dto.categoria,
        duracionMinutos: dto.duracionMinutos,
        notaMinima: dto.notaMinima ?? 11,
        intentos: dto.intentos,
      },
    });
  }
}
