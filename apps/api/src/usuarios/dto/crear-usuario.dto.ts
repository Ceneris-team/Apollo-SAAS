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
export const CE_REGEX = /^[A-Z0-9]{9,12}$/;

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

  @IsIn(['DNI', 'CE'], { message: 'El tipo de documento debe ser DNI o CE' })
  tipoDocumento!: 'DNI' | 'CE';

  // El formato depende del tipo: lo valida el servicio con DNI_REGEX / CE_REGEX.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El número de documento es obligatorio' })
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
