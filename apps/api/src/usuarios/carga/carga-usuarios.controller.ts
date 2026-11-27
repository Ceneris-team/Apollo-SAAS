import {
  Controller,
  Get,
  HttpCode,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  Alcances,
  Roles,
  UsuarioActual,
  type UsuarioSesion,
} from '../../auth/decoradores';
import {
  CargaUsuariosService,
  MAX_BYTES_ARCHIVO,
} from './carga-usuarios.service';

const TIPO_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** HU-09: carga masiva de usuarios desde Excel. La empresa sale siempre de la sesión. */
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
@Controller('usuarios/carga')
export class CargaUsuariosController {
  constructor(private readonly carga: CargaUsuariosService) {}

  /** CA1 (APO-44). */
  @Get('plantilla')
  async plantilla(@UsuarioActual() sesion: UsuarioSesion) {
    return new StreamableFile(await this.carga.plantilla(sesion.empresaId!), {
      type: TIPO_XLSX,
      disposition: 'attachment; filename="plantilla-usuarios.xlsx"',
    });
  }

  /** CA2, CA3 y CA4 (APO-45, APO-46). */
  @Post()
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('archivo', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_BYTES_ARCHIVO, files: 1 },
    }),
  )
  procesar(
    @UsuarioActual() sesion: UsuarioSesion,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    return this.carga.procesar(sesion.empresaId!, archivo);
  }
}
