import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TipoPregunta } from '../generated/prisma/enums';
import { MAX_OPCIONES, MAX_TEXTO_OPCION } from './politica';
export const MSJ_VERSION_PREGUNTAS =
  'Falta la versión del banco de preguntas que estás viendo. Recarga la página e inténtalo de nuevo.';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class OpcionDto {
  @IsString() @MaxLength(MAX_TEXTO_OPCION + 50) texto!: string;
  @IsBoolean() correcta!: boolean;
}

/** Cuerpo para crear o reemplazar una pregunta (PUT envía la pregunta completa). */
export class GuardarPreguntaDto {
  @IsEnum(TipoPregunta) tipo!: TipoPregunta;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(500) enunciado!: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_OPCIONES)
  @ValidateNested({ each: true })
  @Type(() => OpcionDto)
  opciones?: OpcionDto[];
  @IsOptional() @IsBoolean() esVerdadera?: boolean;
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  explicacion!: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() capsulaId?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  segundo?: number | null;
  /** Versión del banco que vio el cliente; si no coincide, 409. Obligatoria (DEF-20). */
  @IsInt({ message: MSJ_VERSION_PREGUNTAS })
  @Min(0, { message: MSJ_VERSION_PREGUNTAS })
  version!: number;
}

export class VersionPreguntasDto {
  @Transform(({ value }: { value: unknown }) =>
    value === undefined || value === '' ? undefined : Number(value),
  )
  @IsInt({ message: MSJ_VERSION_PREGUNTAS })
  @Min(0, { message: MSJ_VERSION_PREGUNTAS })
  version!: number;
}

export class OrdenPreguntasDto {
  @IsInt()
  @Min(0)
  version!: number;

  @IsArray()
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class RegenerarPreguntaDto {
  @IsInt({ message: MSJ_VERSION_PREGUNTAS })
  @Min(0, { message: MSJ_VERSION_PREGUNTAS })
  version!: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  instruccion?: string;
}

export class MarcarRevisadaDto {
  @IsBoolean()
  revisada!: boolean;
}
