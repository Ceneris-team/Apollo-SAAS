import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialesService } from './materiales.service';
import { IniciarMaterialDto, LimiteMaterialDto } from './materiales.dto';
import { GuardarTranscripcionDto } from './transcripcion.dto';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones/:cursoId/materiales')
export class MaterialesController {
  constructor(private readonly servicio: MaterialesService) {}
  @Get()
  listar(@UsuarioActual() s: UsuarioSesion, @Param('cursoId', ParseUUIDPipe) c: string) {
    return this.servicio.listar(s, c);
  }
  @Post()
  iniciar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Body() dto: IniciarMaterialDto,
  ) {
    return this.servicio.iniciar(s, c, dto);
  }
  @Get(':id')
  estado(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.estado(s, c, id);
  }
  @Post(':id/transcripcion')
  guardarTranscripcion(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuardarTranscripcionDto,
  ) {
    return this.servicio.guardarTranscripcion(s, c, id, dto);
  }
  @Post(':id/partes/:numero')
  firmar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('numero', ParseIntPipe) n: number,
  ) {
    return this.servicio.firmar(s, c, id, n);
  }
  @Post(':id/completar')
  completar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.completar(s, c, id);
  }
  @Post(':id/cancelar')
  cancelar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.cancelar(s, c, id);
  }
  @Post(':id/reintentar')
  reintentar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.reintentar(s, c, id);
  }
  @Post(':id/reintentar-render')
  reintentarRender(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.reintentarRender(s, c, id);
  }
  @Post(':id/reintentar-video')
  reintentarVideo(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.reintentarVideo(s, c, id);
  }
  @Post(':id/reintentar-transcripcion')
  reintentarTranscripcion(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) c: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicio.reintentarTranscripcion(s, c, id);
  }
}

@Roles('SUPERADMIN')
@Alcances({ SUPERADMIN: 'PLATAFORMA' })
@Controller('empresas/:id/limite-material')
export class LimiteMaterialController {
  constructor(private readonly db: PrismaService) {}
  @Get()
  async leer(@Param('id', ParseUUIDPipe) id: string) {
    const empresa = await this.db.empresa.findUnique({
      where: { id },
      select: { maxArchivoBytes: true },
    });
    if (!empresa) throw new NotFoundException('Empresa no encontrada.');
    return { maxArchivoBytes: Number(empresa.maxArchivoBytes) };
  }
  @Patch()
  async guardar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LimiteMaterialDto) {
    await this.leer(id);
    const empresa = await this.db.empresa.update({
      where: { id },
      data: { maxArchivoBytes: dto.maxArchivoBytes },
      select: { maxArchivoBytes: true },
    });
    return { maxArchivoBytes: Number(empresa.maxArchivoBytes) };
  }
}
