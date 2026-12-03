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
export class LimiteMaterialDto {
  @IsInt({ message: 'El límite debe expresarse en bytes enteros.' })
  @Min(1, { message: 'El límite debe ser mayor que cero.' })
  @Max(MAX_ARCHIVO, { message: 'El límite máximo por archivo es 5 GB (5000 MB).' })
  maxArchivoBytes!: number;
}
