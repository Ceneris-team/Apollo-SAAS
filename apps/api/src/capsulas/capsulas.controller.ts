import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { ActualizarCapsulaDto, CrearCapsulaDto, ReordenarCapsulasDto, VersionDto } from './capsulas.dto';
import { CapsulasService } from './capsulas.service';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId')
export class CapsulasController {
  constructor(private readonly servicio: CapsulasService) {}
  @Get('capsulas')
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) { return this.servicio.listar(s, c); }
  @Post('capsulas')
  crear(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string, @Body() dto: CrearCapsulaDto) { return this.servicio.crear(s, c, dto); }
  @Put('capsulas/orden')
  reordenar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string, @Body() dto: ReordenarCapsulasDto) { return this.servicio.reordenar(s, c, dto); }
  @Patch('capsulas/:id')
  actualizar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarCapsulaDto) { return this.servicio.actualizar(s, c, id, dto); }
  @Delete('capsulas/:id')
  eliminar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string, @Param('id', ParseUUIDPipe) id: string, @Query() q: VersionDto) { return this.servicio.eliminar(s, c, id, q.version); }
  @Get('recorrido')
  recorrido(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) { return this.servicio.recorrido(s, c); }
}
