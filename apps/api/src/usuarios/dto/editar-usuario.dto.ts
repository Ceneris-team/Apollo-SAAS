import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CE_REGEX, DNI_REGEX } from './crear-usuario.dto';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class EditarUsuarioDto {
  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(120)
  nombres?: string;

  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los apellidos son obligatorios' })
  @MaxLength(120)
  apellidos?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  email?: string | null;

  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Matches(DNI_REGEX, { message: 'El DNI debe tener 8 dígitos numéricos' })
  dni?: string;

  @ValidateIf((_, valor: unknown) => valor !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(CE_REGEX, {
    message: 'El carné de extranjería debe tener entre 9 y 12 caracteres alfanuméricos',
  })
  ce?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  numeroDocumentoAnterior?: string | null;
}
