import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class CrearCapacitacionDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo!: string;
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  descripcion!: string;
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  categoria!: string;
  @IsInt()
  @Min(1)
  @Max(2147483647)
  duracionMinutos!: number;
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(20)
  notaMinima: number = 11;
  @IsInt()
  @Min(1)
  @Max(2147483647)
  intentos!: number;
}
