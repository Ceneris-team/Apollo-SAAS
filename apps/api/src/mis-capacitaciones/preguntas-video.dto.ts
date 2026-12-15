import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, IsUUID, MaxLength } from 'class-validator';

/** HU-46: respuesta del trabajador a una pregunta dentro del video. */
export class ResponderPreguntaVideoDto {
  /** La genera el reproductor por envío; un reintento de red repite la misma. */
  @IsUUID()
  clave!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  opciones!: string[];
}
