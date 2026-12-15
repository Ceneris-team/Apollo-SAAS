import { IsNumber, Max, Min } from 'class-validator';

/** HU-45: posición que informa el reproductor (segundo absoluto del material). */
export class RegistrarAvanceVideoDto {
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 3 })
  @Min(0)
  @Max(86_400)
  segundo!: number;
}
