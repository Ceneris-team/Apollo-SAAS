import { IsInt, IsNotEmpty, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { MAX_UPLOAD_BYTES } from '../uploads.constants';

export class IniciarSubidaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/^[^/\\]+$/)
  nombreArchivo!: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+$/)
  tipoContenido!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  tamanoBytes!: number;
}
