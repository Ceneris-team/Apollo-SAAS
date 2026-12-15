import { IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

/** Tope de cordura para los campos (no son límites de negocio). */
export const MAX_USUARIOS = 1_000_000;
export const MAX_ALMACENAMIENTO_BYTES = 100_000_000_000_000; // 100 TB
export const MAX_CREDITOS_IA = 100_000_000;
export const MAX_SEDES = 100_000;

/**
 * HU-03: PATCH /empresas/:id/limites. Cada excepción es obligatoria en el cuerpo:
 * null = usa el valor del plan; un número = excepción para esta empresa.
 */
export class ActualizarLimitesDto {
  @IsString()
  @MaxLength(20)
  planId!: string;

  @ValidateIf((_, v: unknown) => v !== null)
  @IsInt({ message: 'El límite de usuarios debe ser un número entero' })
  @Min(1, { message: 'El límite de usuarios debe ser mayor que cero' })
  @Max(MAX_USUARIOS)
  limiteUsuarios!: number | null;

  @ValidateIf((_, v: unknown) => v !== null)
  @IsInt({ message: 'El almacenamiento debe expresarse en bytes enteros' })
  @Min(1, { message: 'El almacenamiento debe ser mayor que cero' })
  @Max(MAX_ALMACENAMIENTO_BYTES)
  limiteAlmacenamientoBytes!: number | null;

  @ValidateIf((_, v: unknown) => v !== null)
  @IsInt({ message: 'Los créditos de IA deben ser un número entero' })
  @Min(0, { message: 'Los créditos de IA no pueden ser negativos' })
  @Max(MAX_CREDITOS_IA)
  limiteCreditosIa!: number | null;

  /**
   * DEF-59 (HU-14): sedes activas. Opcional para no romper clientes anteriores:
   * ausente = se conserva; null = valor del plan.
   */
  @IsOptional()
  @ValidateIf((_, v: unknown) => v !== null)
  @IsInt({ message: 'El límite de sedes debe ser un número entero' })
  @Min(1, { message: 'El límite de sedes debe ser mayor que cero' })
  @Max(MAX_SEDES)
  limiteSedes?: number | null;
}
