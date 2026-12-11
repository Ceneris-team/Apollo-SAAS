import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

const MSJ_NOMBRE = 'El nombre es obligatorio';
const MSJ_NOMBRE_LARGO = 'El nombre admite hasta 120 caracteres';
const MSJ_AREA = 'Selecciona el área a la que pertenece el puesto';

export class GuardarAreaDto {
  @Transform(limpiar)
  @IsString({ message: MSJ_NOMBRE })
  @IsNotEmpty({ message: MSJ_NOMBRE })
  @MaxLength(120, { message: MSJ_NOMBRE_LARGO })
  nombre!: string;
}

/** HU-15 CA1: el puesto se registra dentro del área elegida. */
export class GuardarPuestoDto extends GuardarAreaDto {
  @IsUUID('4', { message: MSJ_AREA })
  areaId!: string;
}

/** Edición parcial: lo que no se envía se conserva. */
export class ActualizarPuestoDto {
  @ValidateIf((o: ActualizarPuestoDto) => o.nombre !== undefined)
  @Transform(limpiar)
  @IsString({ message: MSJ_NOMBRE })
  @IsNotEmpty({ message: MSJ_NOMBRE })
  @MaxLength(120, { message: MSJ_NOMBRE_LARGO })
  nombre?: string;

  /**
   * DEF-32: ausente se conserva; null u otro valor que no sea un UUID responde
   * 400 (un puesto no puede quedarse sin área).
   */
  @ValidateIf((o: ActualizarPuestoDto) => o.areaId !== undefined)
  @IsUUID('4', { message: MSJ_AREA })
  areaId?: string;
}
