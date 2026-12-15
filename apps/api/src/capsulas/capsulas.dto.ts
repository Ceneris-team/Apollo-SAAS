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
import { Opcional } from '../validacion';
import { MAX_CAPSULAS } from './politica';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const vacioANulo = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

class PantallaDto {
  @Transform(trim) @IsString() @MaxLength(5000) texto!: string;
  // `null` (o un texto vacío) es «sin imagen»: se admite a propósito.
  @IsOptional()
  @Transform(vacioANulo)
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  imagenUrl?: string;
  @Opcional() @IsBoolean() imagenRequerida?: boolean;
}

class RangoCapsulaDto {
  @Opcional() @ValidateNested() @Type(() => PantallaDto) pantalla?: PantallaDto;
  @Opcional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  inicioSeg?: number;
  @Opcional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  finSeg?: number;
  @Opcional() @IsInt() @Min(1) desde?: number;
  /** `null` es «hasta el final»: lo envía el editor cuando no se acota el grupo. */
  @IsOptional() @IsInt() @Min(1) hasta?: number | null;
  /** Versión del recorrido que vio el cliente; si no coincide, 409. */
  @Opcional() @IsInt() @Min(0) version?: number;
}

export class CrearCapsulaDto extends RangoCapsulaDto {
  @IsEnum(TipoCapsula) tipo!: TipoCapsula;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) titulo!: string;
  @IsOptional()
  @Transform(vacioANulo)
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;
  @Opcional() @IsUUID() materialId?: string;
}

export class ActualizarCapsulaDto extends RangoCapsulaDto {
  @Opcional()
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
  @Opcional() @IsUUID() materialId?: string;
  /** HU-26: si el nuevo fragmento deja preguntas fuera, las desancla en vez de responder 409. */
  @Opcional() @IsBoolean() desanclarPreguntas?: boolean;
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
  // Un «?version=» vacío no es la versión 0: se deja tal cual para que responda 400.
  @Opcional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? Number(value) : value))
  @IsInt()
  @Min(0)
  version?: number;
}

/** DELETE de cápsula: `?desanclarPreguntas=true` deja sus preguntas sueltas en el banco. */
export class EliminarCapsulaDto extends VersionDto {
  @Opcional()
  @Transform(({ value }) => (value === undefined ? undefined : value === true || value === 'true'))
  @IsBoolean()
  desanclarPreguntas?: boolean;
}

const entero = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);
/** HU-20: tramo de diapositivas que recibirá URLs firmadas. */
export class TramoDiapositivasDto {
  @Opcional() @Transform(entero) @IsInt() @Min(1) desde?: number;
  @Opcional() @Transform(entero) @IsInt() @Min(1) @Max(40) cantidad?: number;
}
