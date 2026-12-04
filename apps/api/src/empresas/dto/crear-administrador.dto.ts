import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { DNI_REGEX } from '../../usuarios/dto/crear-usuario.dto';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CrearAdministradorDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(120)
  nombres!: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los apellidos son obligatorios' })
  @MaxLength(120)
  apellidos!: string;

  @Transform(recortar)
  @Matches(DNI_REGEX, { message: 'El DNI debe tener 8 dígitos numéricos' })
  numeroDocumento!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  email!: string;
}
