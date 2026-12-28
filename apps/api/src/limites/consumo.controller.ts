import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { Alcances, Roles } from '../auth/decoradores';
import { ConsumoPlataformaService } from './consumo-plataforma.service';

@Roles('SUPERADMIN')
@Alcances({ SUPERADMIN: 'PLATAFORMA' })
@Controller('consumo')
export class ConsumoController {
  constructor(private readonly servicio: ConsumoPlataformaService) {}

  @Get('empresas')
  @Header('Cache-Control', 'private, no-store')
  consultar(@Query('mes') mes?: string) {
    return this.servicio.consultar(mes ?? '');
  }

  @Get('empresas/exportar')
  @Header('Cache-Control', 'private, no-store')
  async exportar(@Query('mes') mes?: string) {
    const archivo = await this.servicio.exportarExcel(mes ?? '');
    return new StreamableFile(archivo.contenido, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${archivo.nombre}"`,
    });
  }
}
