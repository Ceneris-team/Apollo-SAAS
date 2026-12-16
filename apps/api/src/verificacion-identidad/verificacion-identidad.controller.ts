import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import {
  BandejaIdentidadDto,
  DecisionIdentidadDto,
  EnlaceFotoDto,
  FotoIdentidadDto,
  ReferenciaEnvioDto,
} from './verificacion-identidad.dto';
import { VerificacionIdentidadService } from './verificacion-identidad.service';

function referencia(usuarioId: string, datos: ReferenciaEnvioDto) {
  return { usuarioId, version: datos.version, enviadoEn: new Date(datos.enviadoEn) };
}

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'SEDE' })
@Controller('verificaciones-identidad')
export class VerificacionIdentidadController {
  constructor(private readonly servicio: VerificacionIdentidadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  listar(@UsuarioActual() sesion: UsuarioSesion, @Query() filtros: BandejaIdentidadDto) {
    return this.servicio.listar(sesion, filtros);
  }

  @Get(':usuarioId')
  @Header('Cache-Control', 'private, no-store')
  detalle(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query() datos: ReferenciaEnvioDto,
  ) {
    return this.servicio.detalle(sesion, referencia(usuarioId, datos));
  }

  @Get(':usuarioId/fotos/:foto')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('X-Content-Type-Options', 'nosniff')
  async foto(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param() ruta: FotoIdentidadDto,
    @Query() datos: EnlaceFotoDto,
  ) {
    const contenido = await this.servicio.foto(
      sesion,
      referencia(ruta.usuarioId, datos),
      ruta.foto,
      datos.token,
    );
    return new StreamableFile(contenido, { type: 'image/jpeg' });
  }

  @Get(':usuarioId/fotos/:foto/enlace')
  @Header('Cache-Control', 'private, no-store')
  async enlaceFoto(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param() ruta: FotoIdentidadDto,
    @Query() datos: ReferenciaEnvioDto,
  ) {
    const token = await this.servicio.enlaceFoto(
      sesion,
      referencia(ruta.usuarioId, datos),
      ruta.foto,
    );
    const query = new URLSearchParams({
      version: datos.version,
      enviadoEn: datos.enviadoEn,
      token,
    });
    return { url: `/api/verificaciones-identidad/${ruta.usuarioId}/fotos/${ruta.foto}?${query}` };
  }

  @Post(':usuarioId/decision')
  @Header('Cache-Control', 'private, no-store')
  decidir(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Body() datos: DecisionIdentidadDto,
  ) {
    const envio = referencia(usuarioId, datos);
    if (datos.estado === 'RECHAZADA') {
      return this.servicio.registrar(sesion, envio, {
        estado: 'RECHAZADA',
        motivoRechazo: datos.motivoRechazo ?? '',
      });
    }
    if (datos.motivoRechazo !== undefined) {
      throw new BadRequestException('Una aprobación no admite un motivo de rechazo.');
    }
    return this.servicio.registrar(sesion, envio, { estado: 'APROBADA' });
  }
}
