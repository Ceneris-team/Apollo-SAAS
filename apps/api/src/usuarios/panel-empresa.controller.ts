import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { BuscarUsuariosDto, PaginacionDto } from './dto/buscar-usuarios.dto';
import { EditarUsuarioDto } from './dto/editar-usuario.dto';
import { UsuariosService } from './usuarios.service';

@Roles('SUPERADMIN')
@Alcances({ SUPERADMIN: 'PLATAFORMA' })
@Controller('empresas/:empresaId')
export class PanelEmpresaController {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('usuarios')
  listarUsuarios(
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @UsuarioActual() sesion: UsuarioSesion,
    @Query() filtros: BuscarUsuariosDto,
  ) {
    return this.usuarios.buscar(empresaId, filtros, sesion);
  }

  @Get('capacitaciones')
  async listarCapacitaciones(
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Query() { pagina, tamano }: PaginacionDto,
  ) {
    const where = { empresaId };
    const [total, items] = await this.prisma.$transaction((tx) =>
      Promise.all([
        tx.capacitacion.count({ where }),
        tx.capacitacion.findMany({
          where,
          orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
          skip: (pagina - 1) * tamano,
          take: tamano,
          select: { id: true, titulo: true, categoria: true, duracionMinutos: true, estado: true },
        }),
      ]),
    );
    return { items, total, pagina, tamano, paginas: Math.ceil(total / tamano) };
  }

  @Patch('usuarios/:id/datos')
  editarUsuario(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarUsuarioDto,
  ) {
    return this.usuarios.editar(empresaId, id, dto, sesion);
  }

  @Patch('usuarios/:id/desactivar')
  desactivarUsuario(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usuarios.cambiarActivo(empresaId, sesion.id, id, false, sesion);
  }

  @Patch('usuarios/:id/reactivar')
  reactivarUsuario(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('empresaId', ParseUUIDPipe) empresaId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usuarios.cambiarActivo(empresaId, sesion.id, id, true, sesion);
  }
}
