import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { type CrearCapacitacion } from '@apollo/schemas';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { Opcional } from '../validacion';
import { CapacitacionesService } from './capacitaciones.service';
import { CrearCapacitacionPipe } from './crear-capacitacion.pipe';
import { AmpliarPaqueteIaDto } from './ampliar-paquete-ia.dto';
import { ContenidoIaService } from './contenido-ia.service';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { LimitesModule } from '../limites/limites.module';
import {
  AsignacionesController,
  MatrizPuestosController,
} from './asignaciones/asignaciones.controller';
import { AsignacionesService } from './asignaciones/asignaciones.service';
import { RevisionCursoController } from './revision-curso.controller';
import { RevisionCursoService } from './revision-curso.service';
import { CertificadosConfiguracionController } from './certificados-configuracion.controller';
import { CertificadosConfiguracionService } from './certificados-configuracion.service';
import { PropuestaIaModule } from './propuesta-ia.module';
import { PaqueteIaService } from './paquete-ia.service';
import { JobsModule } from '../jobs/jobs.module';
import { MaterialesModule } from '../materiales/materiales.module';
import { REDONDEOS, type PesosNota } from './pesos-nota';
import { PesosNotaService } from './pesos-nota.service';
import { VigenciaController } from './vigencia.controller';
import { VigenciaService } from './vigencia.service';

export class EvaluarDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(20)
  notaMinima!: number;

  /** HU-53: preguntas al azar por intento; null deja la cantidad sin configurar. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  preguntasEvaluacion?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  tiempoExamenMinutos?: number | null;

  /** HU-54: intentos permitidos por trabajador. Sin enviar no cambia. */
  @Opcional()
  @IsInt()
  @Min(1)
  @Max(100)
  intentos?: number;

  /** HU-54: horas de espera tras un intento desaprobado; 0: sin espera. */
  @Opcional()
  @IsInt()
  @Min(0)
  @Max(720)
  esperaIntentosHoras?: number;
}

/** HU-52: los porcentajes se validan contra las actividades del curso en el servicio. */
class PesosNotaDto {
  @ValidateIf((_, valor) => valor !== null)
  @IsObject()
  pesos!: PesosNota | null;

  @IsIn(REDONDEOS)
  redondeo!: (typeof REDONDEOS)[number];
}

/**
 * HU-12 (CA1) / DEF-167: datos editables de la ficha; el resto se gestiona aparte.
 * Es un PATCH: cada campo es opcional y solo se guardan los enviados.
 * DEF-196: `@IsOptional()` también dejaba pasar null, que la columna no admite.
 * `@Opcional()` valida todo lo que llegue, así que null se rechaza con HTTP 400.
 */
export class EditarDatosDto {
  @Opcional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo?: string;

  @Opcional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  descripcion?: string;

  @Opcional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  categoria?: string;

  @Opcional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  duracionMinutos?: number;
}

class TemaIaDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  tema!: string;
}
@Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
@Controller('capacitaciones')
export class CapacitacionesController {
  constructor(
    private readonly capacitaciones: CapacitacionesService,
    private readonly ia: ContenidoIaService,
    private readonly paqueteIa: PaqueteIaService,
    private readonly pesosNota: PesosNotaService,
  ) {}
  @Get()
  @Roles('ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR')
  listar(@UsuarioActual() sesion: UsuarioSesion) {
    return this.capacitaciones.listar(sesion);
  }
  @Post()
  crear(
    @UsuarioActual() sesion: UsuarioSesion,
    @Body(new CrearCapacitacionPipe()) dto: CrearCapacitacion,
  ) {
    return this.capacitaciones.crear(sesion, dto);
  }

  @Patch(':id')
  editar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarDatosDto,
  ) {
    return this.capacitaciones.editar(sesion, id, dto);
  }

  @Roles('ADMINISTRADOR_EMPRESA')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
  @Patch(':id/evaluacion')
  evaluar(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EvaluarDto,
  ) {
    return this.capacitaciones.evaluar(sesion, id, dto.notaMinima, dto.preguntasEvaluacion, {
      intentos: dto.intentos,
      esperaIntentosHoras: dto.esperaIntentosHoras,
      tiempoExamenMinutos: dto.tiempoExamenMinutos,
    });
  }

  @Get(':id/pesos-nota')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  consultarPesosNota(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pesosNota.consultar(sesion, id);
  }

  @Get(':id/consumo-ia')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  consumoIa(@UsuarioActual() sesion: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.capacitaciones.consumoIa(sesion, id);
  }

  @Put(':id/pesos-nota')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  guardarPesosNota(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PesosNotaDto,
  ) {
    return this.pesosNota.guardar(sesion, id, dto);
  }

  @Roles('ADMINISTRADOR_EMPRESA')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA' })
  @Post('sugerir-con-ia')
  @HttpCode(200)
  sugerir(@UsuarioActual() sesion: UsuarioSesion, @Body() dto: TemaIaDto) {
    return this.ia.sugerir(sesion.empresaId!, sesion.id, dto.tema);
  }

  @Post(':id/paquete-ia')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  @HttpCode(HttpStatus.ACCEPTED)
  generarPaquete(@UsuarioActual() sesion: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.paqueteIa.iniciar(sesion, id);
  }

  @Post(':id/paquete-ia/ampliar')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  @HttpCode(HttpStatus.ACCEPTED)
  ampliarPaquete(
    @UsuarioActual() sesion: UsuarioSesion,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AmpliarPaqueteIaDto,
  ) {
    return this.paqueteIa.iniciar(sesion, id, dto.modo);
  }

  @Get(':id/paquete-ia')
  @Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' })
  estadoPaquete(@UsuarioActual() sesion: UsuarioSesion, @Param('id', ParseUUIDPipe) id: string) {
    return this.paqueteIa.estado(sesion, id);
  }
}
@Module({
  imports: [AiGatewayModule, JobsModule, LimitesModule, MaterialesModule, PropuestaIaModule],
  controllers: [
    CapacitacionesController,
    AsignacionesController,
    MatrizPuestosController,
    RevisionCursoController,
    CertificadosConfiguracionController,
    VigenciaController,
  ],
  providers: [
    CapacitacionesService,
    PaqueteIaService,
    PesosNotaService,
    AsignacionesService,
    RevisionCursoService,
    CertificadosConfiguracionService,
    VigenciaService,
  ],
})
export class CapacitacionesModule {}
