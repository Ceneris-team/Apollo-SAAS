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
  @IsInt() @Min(1) @Max(MAX_ARCHIVO) maxArchivoBytes!: number;
}
