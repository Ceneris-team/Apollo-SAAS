import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MSJ_PASSWORD_REGLAS } from './mensajes';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export class CambiarPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu contraseña temporal.' })
  @MaxLength(1024)
  passwordActual!: string;

  @IsString()
  @MinLength(PASSWORD_MIN, { message: MSJ_PASSWORD_REGLAS })
  @MaxLength(PASSWORD_MAX, {
    message: 'La nueva contraseña no puede superar los 128 caracteres.',
  })
  @Matches(/\p{L}/u, { message: MSJ_PASSWORD_REGLAS })
  @Matches(/\d/, { message: MSJ_PASSWORD_REGLAS })
  passwordNueva!: string;
}
