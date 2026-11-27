import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  Alcances,
  Roles,
  UsuarioActual,
  type UsuarioSesion,
} from '../auth/decoradores';
import { AreasService } from './areas.service';
import {
  ActualizarPuestoDto,
  GuardarAreaDto,
  GuardarPuestoDto,
} from './organizacion.dto';
import { PuestosService } from './puestos.service';

const uuid = () => new ParseUUIDPipe({ version: '4' });

/** HU-15: áreas de la propia empresa. La empresa sale siempre de la sesión. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('areas')
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get()
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.areas.listar(sesion.empresaId!);
  }

  @Post()
  crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: GuardarAreaDto) {
    return this.areas.crear(sesion.empresaId!, dto.nombre);
  }

  @Patch(':id')
  renombrar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
    @Body() dto: GuardarAreaDto,
  ) {
    return this.areas.renombrar(sesion.empresaId!, id, dto.nombre);
  }

  @Patch(':id/desactivar')
  desactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.areas.cambiarActiva(sesion.empresaId!, id, false);
  }

  @Patch(':id/reactivar')
  reactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.areas.cambiarActiva(sesion.empresaId!, id, true);
  }

  @Delete(':id')
  @HttpCode(204)
  eliminar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.areas.eliminar(sesion.empresaId!, id);
  }
}

/** HU-15: puestos de la propia empresa, cada uno dentro de un área. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('puestos')
export class PuestosController {
  constructor(private readonly puestos: PuestosService) {}

  @Get()
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.puestos.listar(sesion.empresaId!);
  }

  @Post()
  crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: GuardarPuestoDto) {
    return this.puestos.crear(sesion.empresaId!, dto);
  }

  @Patch(':id')
  actualizar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
    @Body() dto: ActualizarPuestoDto,
  ) {
    return this.puestos.actualizar(sesion.empresaId!, id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.puestos.cambiarActivo(sesion.empresaId!, id, false);
  }

  @Patch(':id/reactivar')
  reactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.puestos.cambiarActivo(sesion.empresaId!, id, true);
  }

  @Delete(':id')
  @HttpCode(204)
  eliminar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', uuid()) id: string,
  ) {
    return this.puestos.eliminar(sesion.empresaId!, id);
  }
}
