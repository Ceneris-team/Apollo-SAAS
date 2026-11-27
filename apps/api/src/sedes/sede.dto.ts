import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

/** '' o null significan «sin fecha»: la vigencia es opcional. */
const fechaOpcional = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

/** Fecha de calendario AAAA-MM-DD (sin hora), años 1900 a 9999. */
export const FECHA_REGEX =
  /^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MSJ_FECHA = 'La fecha debe tener el formato AAAA-MM-DD';

/** Ubicación y vigencia: opcionales al crear y al editar. */
class DatosOpcionalesSedeDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.trim().replace(/\s+/g, ' ') || null
      : value,
  )
  @IsString()
  @MaxLength(250, { message: 'La ubicación admite hasta 250 caracteres' })
  ubicacion?: string | null;

  @IsOptional()
  @Transform(fechaOpcional)
  @Matches(FECHA_REGEX, { message: MSJ_FECHA })
  vigenciaDesde?: string | null;

  @IsOptional()
  @Transform(fechaOpcional)
  @Matches(FECHA_REGEX, { message: MSJ_FECHA })
  vigenciaHasta?: string | null;
}

/** HU-14 CA1: nombre obligatorio; ubicación y fechas de vigencia opcionales. */
export class GuardarSedeDto extends DatosOpcionalesSedeDto {
  @Transform(limpiar)
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(120, { message: 'El nombre admite hasta 120 caracteres' })
  nombre!: string;
}

/**
 * Edición parcial: solo cambia lo que se envía. Un campo ausente se conserva;
 * en ubicación y vigencia, null (o '') lo deja vacío. El nombre, si se envía,
 * no puede quedar vacío.
 */
export class ActualizarSedeDto extends DatosOpcionalesSedeDto {
  @ValidateIf((o: ActualizarSedeDto) => o.nombre !== undefined)
  @Transform(limpiar)
  @IsString({ message: 'El nombre es obligatorio' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(120, { message: 'El nombre admite hasta 120 caracteres' })
  nombre?: string;
}
