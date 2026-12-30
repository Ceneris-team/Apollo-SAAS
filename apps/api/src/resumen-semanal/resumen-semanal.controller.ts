import { Controller, Get, Header } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { ResumenSemanalService } from './resumen-semanal.service';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
@Controller('resumen-semanal')
export class ResumenSemanalController {
  constructor(private readonly servicio: ResumenSemanalService) {}

  @Get('historial')
  @Header('Cache-Control', 'private, no-store')
  historial(@UsuarioActual() sesion: UsuarioSesion) {
    return this.servicio.consultarHistorial(sesion);
  }

  @Roles('SUPERVISOR')
  @Alcances({ SUPERVISOR: 'EMPRESA' })
  @Get('mi-vista-previa')
  @Header('Cache-Control', 'private, no-store')
  miVistaPrevia(@UsuarioActual() sesion: UsuarioSesion) {
    return this.servicio.obtenerVistaPreviaSupervisor(sesion);
  }
}
