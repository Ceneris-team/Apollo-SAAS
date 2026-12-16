import { Transform } from 'class-transformer';
import { MSJ_MOTIVO_RECHAZO_IDENTIDAD } from '@apollo/schemas';
import {
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { FOTOS_IDENTIDAD } from '../auth/fotos-identidad';
import { EstadoIdentidad } from '../generated/prisma/enums';
import { PaginacionDto } from '../usuarios/dto/buscar-usuarios.dto';

export class BandejaIdentidadDto extends PaginacionDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(EstadoIdentidad, { message: 'Estado de verificación no válido.' })
  estado?: EstadoIdentidad;
}

export class FotoIdentidadDto {
  @IsUUID()
  usuarioId!: string;

  @IsIn(FOTOS_IDENTIDAD, { message: 'Elige anverso, reverso o selfie.' })
  foto!: (typeof FOTOS_IDENTIDAD)[number];
}

/** La versión del consentimiento y la fecha distinguen el intento exacto de HU-60. */
export class ReferenciaEnvioDto {
  @Matches(/^[a-f0-9]{64}$/, { message: 'Versión del consentimiento no válida.' })
  version!: string;

  @IsISO8601({ strict: true, strictSeparator: true }, { message: 'Fecha de envío no válida.' })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, {
    message: 'Usa la fecha y hora UTC del envío con sus milisegundos.',
  })
  enviadoEn!: string;
}

export class EnlaceFotoDto extends ReferenciaEnvioDto {
  @IsString()
  @MaxLength(56)
  token!: string;
}

export class DecisionIdentidadDto extends ReferenciaEnvioDto {
  @IsIn(['APROBADA', 'RECHAZADA'], { message: 'Elige aprobar o rechazar la solicitud.' })
  estado!: 'APROBADA' | 'RECHAZADA';

  @ValidateIf(
    (datos: DecisionIdentidadDto) =>
      datos.estado === 'RECHAZADA' || datos.motivoRechazo !== undefined,
  )
  @IsString({ message: MSJ_MOTIVO_RECHAZO_IDENTIDAD })
  motivoRechazo?: string;
}
