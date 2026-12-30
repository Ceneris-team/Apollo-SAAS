import { Controller, Get, Query } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { BitacoraService } from './bitacora.service';

@Roles('SUPERADMIN', 'ADMINISTRADOR_EMPRESA')
@Alcances({
  SUPERADMIN: 'PLATAFORMA',
  ADMINISTRADOR_EMPRESA: 'EMPRESA',
})
@Controller('bitacora')
export class BitacoraController {
  constructor(private readonly bitacora: BitacoraService) {}

  @Get()
  consultar(@UsuarioActual() sesion: UsuarioSesion, @Query() query: Record<string, unknown>) {
    return this.bitacora.consultar(sesion, query);
  }
}
