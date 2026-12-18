import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsUUID,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CambioMatrizDto {
  @IsUUID('4')
  puestoId!: string;

  @IsUUID('4')
  capacitacionId!: string;

  @IsBoolean()
  obligatoria!: boolean;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha límite debe tener el formato AAAA-MM-DD.' })
  fechaLimite?: string | null;
}

export class GuardarMatrizDto {
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CambioMatrizDto)
  cambios!: CambioMatrizDto[];
}

export const MAX_PUESTOS_ASIGNADOS = 300;

export class PuestoAsignadoDto {
  @IsUUID('4', { message: 'El puesto no es válido.' })
  puestoId!: string;

  /** Día límite en el calendario de Perú (AAAA-MM-DD); vacío o null: sin fecha límite. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha límite debe tener el formato AAAA-MM-DD.' })
  fechaLimite?: string | null;
}

/** APO-43 / RQ-50: conjunto completo de puestos que deben completar la capacitación. */
export class AsignarPuestosDto {
  @IsArray({ message: 'Envía la lista de puestos.' })
  @ArrayMaxSize(MAX_PUESTOS_ASIGNADOS, {
    message: `Se pueden asignar hasta ${MAX_PUESTOS_ASIGNADOS} puestos.`,
  })
  @ValidateNested({ each: true })
  @Type(() => PuestoAsignadoDto)
  puestos!: PuestoAsignadoDto[];
}
