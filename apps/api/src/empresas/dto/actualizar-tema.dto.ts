import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';
import { COLOR_HEX_REGEX } from '../tema';

/**
 * Ausente → sin cambios; '' o null → null (volver al color por defecto); el resto,
 * recortado y en minúsculas.
 */
const normalizarColor = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'string') return value;
  return value.trim().toLowerCase() || null;
};

const MSJ_FORMATO = 'El color debe tener el formato #RRGGBB';

/** HT-08: colores de marca de la empresa. null = tema Apollo por defecto. */
export class ActualizarTemaDto {
  @Transform(normalizarColor)
  @IsOptional()
  @IsString()
  @Matches(COLOR_HEX_REGEX, { message: MSJ_FORMATO })
  colorPrimario?: string | null;

  @Transform(normalizarColor)
  @IsOptional()
  @IsString()
  @Matches(COLOR_HEX_REGEX, { message: MSJ_FORMATO })
  colorAcento?: string | null;
}
