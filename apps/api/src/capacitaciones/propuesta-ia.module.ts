import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { z } from '@apollo/schemas';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { JobsModule } from '../jobs/jobs.module';
import { PrismaModule } from '../prisma/prisma.module';
import { LimitesModule } from '../limites/limites.module';
import { ContenidoIaService } from './contenido-ia.service';
import { PropuestaIaService } from './propuesta-ia.service';

const solicitudPrevia = z.union([
  z.object({ tema: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ ejemplo: z.literal(true) }).strict(),
]);
const confirmarPrevia = z.object({ vistaPreviaId: z.string().uuid() }).strict();

@Controller('capacitaciones/propuestas-ia')
@Roles('ADMINISTRADOR_EMPRESA')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
export class PropuestaIaController {
  constructor(private readonly propuestas: PropuestaIaService) {}

  @Post('vista-previa')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  vistaPrevia(@UsuarioActual() sesion: UsuarioSesion, @Body() cuerpo: unknown) {
    const solicitud = solicitudPrevia.safeParse(cuerpo);
    if (!solicitud.success)
      throw new BadRequestException('Ingresa un tema de hasta 1000 caracteres.');
    return 'ejemplo' in solicitud.data
      ? this.propuestas.vistaPreviaEjemplo(sesion)
      : this.propuestas.vistaPrevia(sesion, solicitud.data.tema);
  }

  @Post()
  @HttpCode(202)
  iniciar(@UsuarioActual() sesion: UsuarioSesion, @Body() cuerpo: unknown) {
    const solicitud = confirmarPrevia.safeParse(cuerpo);
    if (!solicitud.success)
      throw new BadRequestException('Selecciona una vista previa antes de validar.');
    return this.propuestas.iniciar(sesion, solicitud.data.vistaPreviaId);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  estado(@UsuarioActual() sesion: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.propuestas.estado(sesion, id);
  }

  @Post(':id/corregir')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  corregir(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() cuerpo: unknown,
  ) {
    const solicitud = z
      .object({ instrucciones: z.string().trim().max(1000).default('') })
      .strict()
      .safeParse(cuerpo);
    if (!solicitud.success)
      throw new BadRequestException('Las instrucciones admiten hasta 1000 caracteres.');
    return this.propuestas.corregir(sesion, id, solicitud.data.instrucciones);
  }
}

@Module({
  imports: [AiGatewayModule, JobsModule, PrismaModule, LimitesModule],
  controllers: [PropuestaIaController],
  providers: [PropuestaIaService, ContenidoIaService],
  exports: [ContenidoIaService],
})
export class PropuestaIaModule {}
