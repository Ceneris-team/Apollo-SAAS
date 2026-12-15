import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TipoCapsula } from '../generated/prisma/enums';
import { MAX_CAPSULAS } from './politica';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const vacioANulo = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

class PantallaDto {
  @Transform(trim) @IsString() @MaxLength(5000) texto!: string;
  @IsOptional()
  @Transform(vacioANulo)
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  imagenUrl?: string;
  @IsOptional() @IsBoolean() imagenRequerida?: boolean;
}

class RangoCapsulaDto {
  @IsOptional() @ValidateNested() @Type(() => PantallaDto) pantalla?: PantallaDto;
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  inicioSeg?: number;
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  finSeg?: number;
  @IsOptional() @IsInt() @Min(1) desde?: number;
  @IsOptional() @IsInt() @Min(1) hasta?: number;
  /** Versión del recorrido que vio el cliente; si no coincide, 409. */
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(0) version?: number;
}

export class CrearCapsulaDto extends RangoCapsulaDto {
  @IsEnum(TipoCapsula) tipo!: TipoCapsula;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) titulo!: string;
  @IsOptional()
  @Transform(vacioANulo)
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;
  @IsOptional() @IsUUID() materialId?: string;
}

export class ActualizarCapsulaDto extends RangoCapsulaDto {
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  titulo?: string;
  @IsOptional()
  @Transform(vacioANulo)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;
  @IsOptional() @IsUUID() materialId?: string;
  /** HU-26: si el nuevo fragmento deja preguntas fuera, las desancla en vez de responder 409. */
  @IsOptional() @IsBoolean() desanclarPreguntas?: boolean;
}

export class ReordenarCapsulasDto {
  @IsInt() @Min(0) version!: number;
  @IsArray()
  @ArrayMaxSize(MAX_CAPSULAS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class VersionDto {
  @ValidateIf((_, v) => v !== undefined)
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? Number(value) : value))
  @IsInt()
  @Min(0)
  version?: number;
}

/** DELETE de cápsula: `?desanclarPreguntas=true` deja sus preguntas sueltas en el banco. */
export class EliminarCapsulaDto extends VersionDto {
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : value === true || value === 'true'))
  @IsBoolean()
  desanclarPreguntas?: boolean;
}

const entero = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);
/** HU-20: tramo de diapositivas que recibirá URLs firmadas. */
export class TramoDiapositivasDto {
  @IsOptional() @Transform(entero) @IsInt() @Min(1) desde?: number;
  @IsOptional() @Transform(entero) @IsInt() @Min(1) @Max(40) cantidad?: number;
}
