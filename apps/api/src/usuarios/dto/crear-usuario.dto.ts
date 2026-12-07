import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { USUARIO_REGEX } from '../nombre-usuario';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Roles que un administrador de empresa puede asignar. */
export const ROLES_ASIGNABLES = ['SUPERVISOR', 'TRABAJADOR'] as const;
export type RolAsignable = (typeof ROLES_ASIGNABLES)[number];

export const DNI_REGEX = /^\d{8}$/;
/** Carné de extranjería: 9 a 12 caracteres alfanuméricos. */

export class CrearUsuarioDto {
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

  @IsIn(['DNI'], { message: 'El DNI es obligatorio para usuarios nuevos' })
  tipoDocumento!: 'DNI' | 'CE';

  @Transform(recortar)
  @Matches(DNI_REGEX, { message: 'El DNI debe tener 8 dígitos numéricos' })
  numeroDocumento!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(USUARIO_REGEX, {
    message:
      'El usuario debe tener de 3 a 50 caracteres: minúsculas, números, punto, guion o guion bajo',
  })
  usuario!: string;

  @IsIn(ROLES_ASIGNABLES, { message: 'El rol debe ser Supervisor o Trabajador' })
  rol!: RolAsignable;

  @IsUUID('4', { message: 'Selecciona una sede' })
  sedeId!: string;

  @IsUUID('4', { message: 'Selecciona un área' })
  areaId!: string;

  @IsUUID('4', { message: 'Selecciona un puesto' })
  puestoId!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  )
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  email?: string;
}
