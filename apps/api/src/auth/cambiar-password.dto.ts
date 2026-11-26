import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** HU-07 (APO-36): al menos 8 caracteres, con letras y números. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const MSJ_PASSWORD_REGLAS =
  'La nueva contraseña debe tener al menos 8 caracteres, con letras y números.';

export class CambiarPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu contraseña actual' })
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
