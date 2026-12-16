import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { normalizar } from '../nombre-usuario';

export const MSJ_SIN_FILTROS = 'Aplica al menos un filtro para buscar.';
export const MSJ_AREA_NO_VALIDA = 'El área no es válida';
export const TAMANO_PAGINA_DEFECTO = 20;
export const TAMANO_PAGINA_MAX = 100;
// El offset de Prisma debe caber en un entero de 32 bits para cualquier tamaño admitido.
const PAGINA_MAX = Math.floor(2_147_483_647 / TAMANO_PAGINA_MAX) + 1;

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class PaginacionDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero.' })
  @Min(1, { message: 'La página debe ser al menos 1.' })
  @Max(PAGINA_MAX, { message: `La página no puede superar ${PAGINA_MAX}.` })
  pagina: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TAMANO_PAGINA_MAX)
  tamano: number = TAMANO_PAGINA_DEFECTO;
}

/** HU-10 (APO-50): filtros de la búsqueda; todos se combinan con Y. */
export class BuscarUsuariosDto extends PaginacionDto {
  /** Fragmento de nombres, apellidos o usuario (sin importar tildes ni mayúsculas). */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MinLength(2, { message: 'Escribe al menos 2 letras del nombre' })
  @MaxLength(100)
  nombre?: string;

  /** Fragmento del DNI o carné de extranjería. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  @Matches(/^[A-Z0-9]{1,12}$/, {
    message: 'El documento solo admite letras y números',
  })
  documento?: string;

  @IsOptional()
  @Transform(recortar)
  @IsUUID('4', { message: MSJ_AREA_NO_VALIDA })
  areaId?: string;

  @IsOptional()
  @Transform(recortar)
  @IsUUID('4', { message: 'La sede no es válida' })
  sedeId?: string;

  @IsOptional()
  @Transform(recortar)
  @IsUUID('4', { message: 'El puesto no es válido' })
  puestoId?: string;

  @IsOptional()
  @Transform(recortar)
  @IsIn(['activo', 'inactivo'], {
    message: 'El estado debe ser activo o inactivo',
  })
  estado?: 'activo' | 'inactivo';
}

/**
 * Palabras con las que se busca por nombre, ya normalizadas: «!!» o «¿?» no
 * dejan ninguna y no cuentan como filtro (DEF-06).
 */
export function palabrasNombre(nombre: string | undefined) {
  return normalizar(nombre ?? '')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Detalle 1 de HU-10: por el volumen de registros se exige al menos un filtro
 * efectivo, evaluado después de normalizar los valores.
 */
export function tieneFiltros(dto: BuscarUsuariosDto) {
  return Boolean(
    palabrasNombre(dto.nombre).length > 0 ||
    dto.documento ||
    dto.sedeId ||
    dto.areaId ||
    dto.puestoId ||
    dto.estado,
  );
}
