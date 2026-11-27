import {
  Body,
  Controller,
  Get,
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
import { ActualizarSedeDto, GuardarSedeDto } from './sede.dto';
import { SedesService } from './sedes.service';

/** HU-14: sedes de la propia empresa. La empresa sale siempre de la sesión. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('sedes')
export class SedesController {
  constructor(private readonly sedes: SedesService) {}

  @Get()
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.sedes.listar(sesion.empresaId!);
  }

  @Post()
  crear(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: GuardarSedeDto) {
    return this.sedes.crear(sesion.empresaId!, dto);
  }

  @Patch(':id')
  actualizar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarSedeDto,
  ) {
    return this.sedes.actualizar(sesion.empresaId!, id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.sedes.cambiarActiva(sesion.empresaId!, id, false);
  }

  @Patch(':id/reactivar')
  reactivar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.sedes.cambiarActiva(sesion.empresaId!, id, true);
  }
}
