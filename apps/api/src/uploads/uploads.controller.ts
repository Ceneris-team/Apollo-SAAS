import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { IniciarSubidaDto } from './dto/iniciar-subida.dto';
import { UploadsService } from './uploads.service';

@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('uploads/multipart')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post()
  iniciar(@UsuarioActual() usuario: UsuarioSesion, @Body() dto: IniciarSubidaDto) {
    return this.uploads.iniciar(usuario, dto);
  }

  @Get(':id')
  obtener(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.uploads.obtener(usuario, id);
  }

  @Post(':id/parts/:partNumber/url')
  @HttpCode(200)
  firmarParte(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('partNumber', ParseIntPipe) partNumber: number,
  ) {
    return this.uploads.firmarParte(usuario, id, partNumber);
  }

  @Post(':id/complete')
  @HttpCode(200)
  completar(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.uploads.completar(usuario, id);
  }

  @Delete(':id')
  @HttpCode(200)
  cancelar(
    @UsuarioActual() usuario: UsuarioSesion,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.uploads.cancelar(usuario, id);
  }
}
