import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { FrecuenciaResumen, RegionPerfil } from '../generated/prisma/enums';

const texto = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ActualizarPerfilDto {
  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Transform(texto)
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tus nombres.' })
  @MaxLength(120)
  nombres?: string;

  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Transform(texto)
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tus apellidos.' })
  @MaxLength(120)
  apellidos?: string;

  @IsOptional()
  @Transform(texto)
  @IsEmail({}, { message: 'Ingresa un correo válido.' })
  @MaxLength(254)
  email?: string | null;

  @IsOptional()
  @Transform(texto)
  @Matches(/^\+[1-9]\d{5,14}$/, {
    message:
      'Ingresa el teléfono con código internacional, por ejemplo +51987654321.',
  })
  telefono?: string | null;

  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @IsEnum(RegionPerfil)
  regionPerfil?: RegionPerfil;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  passwordActual?: string;
}

export class PreferenciasPerfilDto {
  @IsEnum(FrecuenciaResumen)
  frecuencia!: FrecuenciaResumen;

  @IsBoolean()
  nuevosAccesos!: boolean;

  @IsBoolean()
  intentosFallidos!: boolean;

  @IsBoolean()
  cambiosSeguridad!: boolean;

  @IsBoolean()
  nuevasEmpresas!: boolean;

  @IsBoolean()
  estadoEmpresas!: boolean;

  @IsBoolean()
  facturacion!: boolean;
}
