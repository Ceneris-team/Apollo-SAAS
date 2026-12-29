import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_ARCHIVO } from './politica';

export class IniciarMaterialDto {
  @IsUUID('4') clienteId!: string;
  @IsString() @IsNotEmpty() @MaxLength(240) nombre!: string;
  @IsInt() @Min(1) bytes!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9+/]{43}=$/, { each: true })
  hashes!: string[];
}
/**
 * DEF-253 (APO-516): el campo viaja en bytes, pero la pantalla lo pide en MB,
 * así que ningún mensaje puede hablar de bytes (CA-04). Para un valor que no
 * es un entero —decimal, texto, lista, nulo o ausente— se repite el mismo
 * texto del modal de límite, que nombra el rango en MB y GB.
 */
const MSJ_LIMITE_RANGO = 'Ingresa un límite mayor que cero y de hasta 5000 MB (5 GB).';

export class LimiteMaterialDto {
  @IsInt({ message: MSJ_LIMITE_RANGO })
  @Min(1, { message: 'El límite debe ser mayor que cero.' })
  @Max(MAX_ARCHIVO, { message: 'El límite máximo por archivo es 5 GB (5000 MB).' })
  maxArchivoBytes!: number;
}
