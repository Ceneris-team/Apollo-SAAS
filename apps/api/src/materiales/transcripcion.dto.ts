import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAX_SEGMENTOS_TRANSCRIPCION = 10_000;
export const MAX_CARACTERES_TRANSCRIPCION = 300_000;

export class SegmentoTranscripcionDto {
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  inicioSeg!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  finSeg!: number;

  @IsString()
  @MaxLength(2000)
  texto!: string;
}

export class GuardarTranscripcionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SEGMENTOS_TRANSCRIPCION)
  @ValidateNested({ each: true })
  @Type(() => SegmentoTranscripcionDto)
  segmentos!: SegmentoTranscripcionDto[];
}
